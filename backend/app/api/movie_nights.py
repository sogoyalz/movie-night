"""Small private movie-night rooms for accounts and invited guests. Votes stay private until reveal."""
import asyncio
from app.schemas.identifiers import MovieId
from app.schemas import movie_night as responses
import secrets
import unicodedata
import uuid
from time import monotonic
from datetime import date, timedelta
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select, update, func, delete
from sqlalchemy.orm import Session, load_only
from starlette.concurrency import run_in_threadpool
from app.db.session import connection_slot, get_db, release_connection
from app.models.account import Account, LoginSession
from app.models.movie import Movie
from app.models.movie_night import MovieNight, NightMember, NightVote
from app.core.config import settings
from app.services.authentication import (GUEST_COOKIE, GUEST_PATH, current_session, guest_session, now,
    require_same_origin, room_access, signed_in, throttle_auth, token_digest)
from app.services import room_signals
from app.services.client_identity import client_identity
from app.services.catalog_assistant import movie_runtime
from app.services.night_host import host_ai_available, read_mood
from app.services.night_matching import fairness, limits_of, member_fit, shortlist
from app.services.redis_store import sliding_window_allow

from app.services.operational_metrics import record_event

router = APIRouter()
GENRES = {'Action','Adventure','Animation','Comedy','Crime','Documentary','Drama','Family','Fantasy','History','Horror','Music','Mystery','Romance','Science Fiction','Thriller','War','Western'}

class Payload(BaseModel):
    model_config = ConfigDict(extra='forbid')
class CreateRoom(Payload):
    title: str = Field(min_length=1, max_length=80)
class JoinRoom(Payload):
    token: str = Field(min_length=32, max_length=100)
class JoinAsGuest(JoinRoom):
    name: str = Field(min_length=1, max_length=24)
    @field_validator('name')
    @classmethod
    def readable(cls, value):
        # Hidden and direction-changing characters could imitate someone else.
        value = ' '.join(unicodedata.normalize('NFKC', value).split())
        if not value.isprintable() or not any(char.isalnum() for char in value) or len(value) > 24:
            raise ValueError('Use letters or numbers')
        return value
class Preferences(Payload):
    genres: list[str] = Field(default_factory=list, max_length=5)
    favorites: list[MovieId] = Field(default_factory=list, max_length=5)
    limits: responses.Limits = Field(default_factory=responses.Limits)
class MoodRequest(Payload):
    message: str = Field(min_length=2, max_length=280)
    use_ai: bool = False
class Ballot(Payload):
    round_id: int = Field(default=1, ge=1)
    movie_id: MovieId
    choice: Literal['yes','pass','veto']
class Winner(Payload):
    movie_id: MovieId


def room_for(db, room_id, account_id, *, write=False, host=False):
    if write:
        # Serialize state transitions and votes through the room row. SQLite's
        # write lock prevents a join/vote racing a start/reveal/selection.
        db.execute(update(MovieNight).where(MovieNight.id == room_id).values(version=MovieNight.version + 1))
        room_signals.touch(db, room_id)
    room = db.get(MovieNight, room_id, populate_existing=True)
    if room is None or db.get(NightMember, (room_id, account_id)) is None:
        raise HTTPException(404, 'Room not found')
    if host and room.host_id != account_id:
        raise HTTPException(403, 'Only the host can do this')
    if write and room.expires_at <= now():
        raise HTTPException(410, 'This room expired. Create a new movie night.')
    return room


def require_state(room, state):
    if room.state != state:
        raise HTTPException(409, f'This action requires the {state} stage')


def member_tastes(db, members):
    """Picked genres plus the genres of released favourites, per member."""
    favorites = {mid for member in members for mid in member.favorites}
    by_id = {m.id: set(m.genres) for m in db.scalars(select(Movie).options(load_only(Movie.id, Movie.genres, raiseload=True))
        .where(Movie.id.in_(favorites), Movie.release_date <= date.today()))}
    return {member.account_id: set(member.genres).union(*(by_id.get(mid, set()) for mid in member.favorites)) for member in members}


def ranked(db, room):
    votes = list(db.scalars(select(NightVote).where(NightVote.room_id == room.id)))
    movies = {m.id:m for m in db.scalars(select(Movie).where(Movie.id.in_(room.candidates)))}
    members = list(db.scalars(select(NightMember).where(NightMember.room_id == room.id).order_by(NightMember.account_id)))
    tastes = member_tastes(db, members)
    result = []
    for movie_id in room.candidates:
        if movie_id not in movies: continue
        choices = [v.choice for v in votes if v.movie_id == movie_id]
        yes, veto = choices.count('yes'), choices.count('veto')
        # Fit comes from saved tastes and limits, so it reveals no one's ballot.
        scores = {m.account_id: member_fit(tastes[m.account_id], limits_of(m), movies[movie_id])['score'] for m in members}
        result.append({'fits':[{'account_id':person,'score':score} for person,score in scores.items()],'fairness':fairness(scores),'movie_id':movie_id, 'yes':yes, 'vetoes':veto, 'eligible':veto == 0,
            'reason': f'{yes} yes ' + ('vote' if yes == 1 else 'votes') + (f', ruled out by {veto} ' + ('veto.' if veto == 1 else 'vetoes.') if veto else ' and no vetoes.')})
    # Ties are explicitly equal; catalog ID makes display order stable, not a hidden tiebreak vote.
    result.sort(key=lambda x:(not x['eligible'], -x['yes'], x['movie_id']))
    best = max((row['yes'] for row in result if row['eligible']), default=None)
    for row in result: row['top_match'] = row['eligible'] and row['yes'] == best
    floor = lambda row: row['fairness']['lowest']
    known = [floor(row) for row in result if row['top_match'] and floor(row) is not None]
    for row in result: row['fairest'] = bool(known) and row['top_match'] and floor(row) == max(known) > min(known)
    return result


def clear_old_guests(db):
    db.execute(delete(Account).where(Account.guest_until <= now()))


def open_invite(db, token):
    """Lock the invited room, so joins cannot race each other or the start."""
    room = db.scalar(select(MovieNight).where(MovieNight.invite_hash == token_digest(token)))
    if room is None: raise HTTPException(404, 'Invite not found or no longer valid')
    db.execute(update(MovieNight).where(MovieNight.id == room.id).values(version=MovieNight.version+1))
    room_signals.touch(db, room.id)
    db.refresh(room)
    if room.invite_hash != token_digest(token):
        raise HTTPException(404, 'Invite not found or no longer valid')
    if room.expires_at <= now(): raise HTTPException(410, 'This invitation expired')
    return room


def require_seat(db, room):
    if room.state != 'lobby': raise HTTPException(409, 'Voting has started; new members cannot join this round')
    if db.scalar(select(func.count()).select_from(NightMember).where(NightMember.room_id == room.id)) >= 8:
        raise HTTPException(409, 'This room is full (eight people maximum)')


def shown_name(member, username):
    return member.display_name or username


@router.post('', status_code=201, response_model=responses.CreatedRoom)
def create(payload: CreateRoom, session: LoginSession = Depends(current_session), db: Session = Depends(get_db)):
    clear_old_guests(db)
    # Account-row lock bounds concurrent room creation for one account.
    db.execute(update(Account).where(Account.id == session.account_id).values(username=Account.username))
    count = db.scalar(select(func.count()).select_from(MovieNight).where(MovieNight.host_id == session.account_id, MovieNight.expires_at > now()))
    if count >= 10: raise HTTPException(429, 'You already have ten active rooms')
    token = secrets.token_urlsafe(32)
    room = MovieNight(id=str(uuid.uuid4()), host_id=session.account_id, title=payload.title.strip() or 'Movie night', invite_hash=token_digest(token), expires_at=now()+timedelta(hours=24), state='lobby', candidates=[])
    db.add(room); db.flush()
    db.add(NightMember(room_id=room.id, account_id=session.account_id, genres=[], favorites=[]))
    db.commit()
    record_event('room_created')
    return {'id':room.id, 'invite_token':token}


@router.get('', response_model=responses.RoomList)
def rooms(session: LoginSession = Depends(current_session), db: Session = Depends(get_db)):
    rows = db.scalars(select(MovieNight).join(NightMember, NightMember.room_id == MovieNight.id).where(NightMember.account_id == session.account_id).order_by(MovieNight.expires_at.desc()).limit(50))
    return {'items':[{'id':r.id,'title':r.title,'state':r.state,'expired':r.expires_at <= now()} for r in rows]}


@router.post('/join', response_model=responses.RoomIdentity)
def join(payload: JoinRoom, request: Request, response: Response, session: LoginSession = Depends(current_session), db: Session = Depends(get_db)):
    room = open_invite(db, payload.token)
    if db.get(NightMember,(room.id,session.account_id)):
        db.commit(); return {'id':room.id}
    kept = {'genres': [], 'favorites': []}
    guest = guest_session(request, db)
    if guest and guest[1].room_id == room.id and room.state == 'lobby':
        # Signing in takes over the guest's seat, so nobody votes twice.
        kept = {'genres': guest[1].genres, 'favorites': guest[1].favorites, 'limits': guest[1].limits}
        db.execute(delete(Account).where(Account.id == guest[0].account_id))
        response.delete_cookie(GUEST_COOKIE, path=GUEST_PATH, httponly=True, secure=settings.is_production, samesite='strict')
    require_seat(db, room)
    db.add(NightMember(room_id=room.id, account_id=session.account_id, **kept)); db.commit()
    record_event('member_joined')
    return {'id':room.id}


def guest_state(session, member):
    return {'guest': {'room_id': member.room_id, 'user': {'id': session.account_id, 'username': member.display_name}, 'csrf_token': session.csrf_token}}


@router.get('/guest', response_model=responses.GuestState)
def guest(request: Request, db: Session = Depends(get_db)):
    found = guest_session(request, db)
    return guest_state(*found) if found else {'guest': None}


@router.post('/guest', status_code=201, response_model=responses.GuestState)
def join_as_guest(payload: JoinAsGuest, request: Request, response: Response, db: Session = Depends(get_db)):
    """A name and an invite are enough for one room, and for nothing else."""
    require_same_origin(request)
    throttle_auth(request, 'guest:' + token_digest(payload.token + client_identity(request)))
    if signed_in(request, db): raise HTTPException(409, 'You are signed in. Join with your account instead.')
    room = open_invite(db, payload.token)
    found = guest_session(request, db)
    if found and found[1].room_id == room.id:
        state = guest_state(*found); db.commit(); return state
    clear_old_guests(db)
    require_seat(db, room)
    taken = {shown_name(member, name).casefold() for member, name in db.execute(select(NightMember, Account.username)
        .join(Account, Account.id == NightMember.account_id).where(NightMember.room_id == room.id))}
    if payload.name.casefold() in taken: raise HTTPException(409, 'Someone in this room already uses that name')
    until = room.expires_at + timedelta(hours=24)  # Results stay readable for a day.
    # ':' is not allowed in usernames and '!' is not a password hash: nobody can sign in as a guest.
    account = Account(username='guest:' + secrets.token_hex(12), password_hash='!', guest_until=until)
    db.add(account); db.flush()
    token = secrets.token_urlsafe(32)
    session = LoginSession(token_hash=token_digest(token), account_id=account.id, csrf_token=secrets.token_hex(32), expires_at=until)
    member = NightMember(room_id=room.id, account_id=account.id, display_name=payload.name, genres=[], favorites=[])
    db.add_all([session, member]); db.flush()
    state = guest_state(session, member)
    db.commit()
    response.set_cookie(GUEST_COOKIE, token, max_age=int((until - now()).total_seconds()), httponly=True,
        secure=settings.is_production, samesite='strict', path=GUEST_PATH)
    record_event('member_joined')
    return state


def room_revision(room, members, votes):
    # Membership/account deletion can cascade without changing room.version.
    return f'{room.version}:{members}:{votes}:{int(room.expires_at <= now())}'


@router.get('/{room_id}/version', response_model=responses.RoomVersion)
async def version(room_id: str, request: Request, after: str | None = Query(None, max_length=80), db: Session = Depends(get_db)):
    """The room's revision. With `after`, answer as soon as it differs, or after a short hold."""
    def read(account_id=None):
        try:
            account_id = account_id or room_access(room_id, request, db).account_id
            room = room_for(db, room_id, account_id)
            members = db.scalar(select(func.count()).select_from(NightMember).where(NightMember.room_id == room_id))
            votes = db.scalar(select(func.count()).select_from(NightVote).where(NightVote.room_id == room_id))
            return account_id, {'revision': room_revision(room, members, votes), 'state': room.state, 'expired': room.expires_at <= now()}
        finally:
            release_connection(db)  # Waiting pages must not hold database connections.

    account_id, current = await run_in_threadpool(read)
    if after is None:
        return current
    deadline = monotonic() + room_signals.HOLD_SECONDS
    with room_signals.waiting(room_id, account_id) as signal:
        while True:
            if signal: signal.clear()  # Before reading, so a change during the read still wakes us.
            async with connection_slot():
                _, current = await run_in_threadpool(read, account_id)
            left = deadline - monotonic()
            if signal is None or left <= 0 or current['expired'] or current['revision'] != after:
                return current
            try:
                await asyncio.wait_for(signal.wait(), min(room_signals.RECHECK_SECONDS, left))
            except TimeoutError:
                pass


@router.get('/{room_id}', response_model=responses.RoomDetail)
def detail(room_id: str, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room = room_for(db, room_id, session.account_id)
    members = db.execute(select(NightMember, Account.username).join(Account,Account.id == NightMember.account_id).where(NightMember.room_id == room_id).order_by(Account.id)).all()
    votes = list(db.scalars(select(NightVote).where(NightVote.room_id == room_id)))
    me = db.get(NightMember,(room_id,session.account_id))
    movies = {m.id:m for m in db.scalars(select(Movie).where(Movie.id.in_(list(set(room.candidates + me.favorites)))))}
    taste, limits = member_tastes(db, [me])[me.account_id], limits_of(me)
    return {'host_ai':host_ai_available(),'revision':room_revision(room,len(members),len(votes)),'id':room.id,'title':room.title,'state':room.state,'is_host':room.host_id == session.account_id,
        'round_id':room.round_id, 'expired':room.expires_at <= now(),'expires_at':room.expires_at.isoformat()+'Z', 'winner_id':room.winner_id,
        'members':[{'account_id':member.account_id,'username':shown_name(member,name),'is_guest':member.display_name is not None,'is_host':member.account_id == room.host_id,'complete':bool(room.candidates) and sum(v.account_id == member.account_id for v in votes) == len(room.candidates)} for member,name in members],
        'preferences':{'genres':me.genres,'favorites':me.favorites,'limits':limits.model_dump()},
        'favorite_movies':[{'id':mid,'title':movies[mid].title} for mid in me.favorites if mid in movies],
        'my_votes':{str(v.movie_id):v.choice for v in votes if v.account_id == session.account_id},
        'movies':[{'id':m.id,'slug':m.slug,'title':m.title,'poster_url':m.poster_url,'genres':m.genres,'year':m.release_date.year,'runtime':movie_runtime(m),'my_fit':member_fit(taste,limits,m)} for mid in room.candidates if (m:=movies.get(mid))],
        'results':ranked(db,room) if room.state in {'revealed','selected'} else []}


@router.put('/{room_id}/preferences', response_model=responses.Ok)
def preferences(room_id: str, payload: Preferences, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room = room_for(db,room_id,session.account_id,write=True); require_state(room,'lobby')
    if any(g not in GENRES for g in payload.genres): raise HTTPException(422,'Unknown genre')
    ids = set(payload.favorites)
    found = set(db.scalars(select(Movie.id).where(Movie.id.in_(ids), Movie.release_date <= date.today())))
    if ids != found: raise HTTPException(422,'Choose favourites from released catalog movies')
    member = db.get(NightMember,(room_id,session.account_id)); member.genres=sorted(set(payload.genres)); member.favorites=sorted(ids)
    member.limits=payload.limits.model_dump(exclude_defaults=True)
    db.commit(); return {'ok':True}


@router.post('/{room_id}/mood', response_model=responses.Mood)
def mood(room_id: str, payload: MoodRequest, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    """Read a mood into choices for the person to check. Nothing here is saved."""
    room = room_for(db, room_id, session.account_id); require_state(room, 'lobby')
    if room.expires_at <= now(): raise HTTPException(410, 'This room expired. Create a new movie night.')
    try:
        allowed, retry = sliding_window_allow('night-host:' + token_digest(str(session.account_id)), 12, 600, required=settings.is_production)
    except RuntimeError:
        raise HTTPException(503, 'The host is unavailable; pick your genres below', headers={'Retry-After': '5'}) from None
    if not allowed:
        raise HTTPException(429, 'You have asked the host a lot. Pick your genres below, or try again in a few minutes.', headers={'Retry-After': str(retry)})
    release_connection(db)  # Never hold a database connection while waiting for the provider.
    return read_mood(payload.message, payload.use_ai)


@router.post('/{room_id}/start', response_model=responses.Ok)
def start(room_id: str, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room = room_for(db,room_id,session.account_id,write=True,host=True); require_state(room,'lobby')
    members = list(db.scalars(select(NightMember).where(NightMember.room_id == room_id)))
    if len(members) < 2: raise HTTPException(409,'Invite at least one friend before starting')
    favorites = {mid for member in members for mid in member.favorites}
    movies = db.scalars(select(Movie).options(load_only(Movie.id, Movie.genres, Movie.tmdb_popularity, Movie.release_date,
        Movie.provider_metadata, Movie.enrichment_data, raiseload=True))
        .where(Movie.release_date <= date.today()).execution_options(yield_per=128))
    candidates = shortlist((m for m in movies if m.id not in favorites), list(member_tastes(db, members).values()),
        [limits_of(member) for member in members], f'{room.id}:{room.round_id}')
    if len(candidates) < 3: raise HTTPException(409,'Not enough released movies for a shortlist')
    room.candidates=[m.id for m in candidates]; room.round_id += 1; room.state='voting'; db.commit()
    record_event('voting_started')
    return {'ok':True}


@router.put('/{room_id}/vote', response_model=responses.Ok)
def vote(room_id: str, payload: Ballot, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room = room_for(db,room_id,session.account_id,write=True); require_state(room,'voting')
    if payload.round_id != room.round_id:
        raise HTTPException(409, 'This ballot belongs to an older round. Reload the room.')
    if payload.movie_id not in room.candidates: raise HTTPException(422,'Movie is not in this shortlist')
    row = db.get(NightVote,(room_id,session.account_id,payload.movie_id))
    if row: row.choice=payload.choice
    else: db.add(NightVote(room_id=room_id,account_id=session.account_id,movie_id=payload.movie_id,choice=payload.choice))
    db.commit(); return {'ok':True}


@router.post('/{room_id}/reveal', response_model=responses.Ok)
def reveal(room_id: str, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room=room_for(db,room_id,session.account_id,write=True,host=True); require_state(room,'voting')
    members=db.scalar(select(func.count()).select_from(NightMember).where(NightMember.room_id == room_id))
    votes=db.scalar(select(func.count()).select_from(NightVote).where(NightVote.room_id == room_id))
    if votes != members*len(room.candidates): raise HTTPException(409,'Everyone must vote on every film before the reveal')
    room.state='revealed'; db.commit(); record_event('results_revealed'); return {'ok':True}


@router.post('/{room_id}/select', response_model=responses.Ok)
def choose(room_id: str, payload: Winner, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room=room_for(db,room_id,session.account_id,write=True,host=True); require_state(room,'revealed')
    if not any(r['movie_id'] == payload.movie_id and r['top_match'] for r in ranked(db,room)):
        raise HTTPException(422,'Choose one of the top matches without a veto')
    room.winner_id=payload.movie_id; room.state='selected'; db.commit(); record_event('movie_selected'); return {'ok':True}


@router.post('/{room_id}/invite', response_model=responses.Invite)
def refresh_invite(room_id: str, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room=room_for(db,room_id,session.account_id,write=True,host=True); require_state(room,'lobby')
    token=secrets.token_urlsafe(32);room.invite_hash=token_digest(token);db.commit()
    return {'invite_token':token}


class RestartRound(Payload):
    round_id: int = Field(ge=1)


@router.post('/{room_id}/restart', response_model=responses.RenewedInvite)
def restart(room_id: str, payload: RestartRound, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room = room_for(db, room_id, session.account_id, write=True, host=True)
    if room.state not in {'voting', 'revealed'} or room.round_id != payload.round_id:
        raise HTTPException(409, 'Only the current unfinished round can be restarted')
    db.execute(delete(NightVote).where(NightVote.room_id == room_id))
    room.candidates = []
    room.winner_id = None
    room.state = 'lobby'
    # Old invitations must not allow a removed member to immediately rejoin.
    token = secrets.token_urlsafe(32)
    room.invite_hash = token_digest(token)
    db.commit()
    return {'ok': True, 'invite_token': token}


class RemoveMember(Payload):
    account_id: MovieId


@router.post('/{room_id}/remove-member', response_model=responses.RenewedInvite)
def remove_member(room_id: str, payload: RemoveMember, session: LoginSession = Depends(room_access), db: Session = Depends(get_db)):
    room = room_for(db, room_id, session.account_id, write=True, host=True)
    require_state(room, 'lobby')
    if payload.account_id == room.host_id:
        raise HTTPException(422, 'The host must stay in the room')
    member = db.get(NightMember, (room_id, payload.account_id))
    if member is None:
        raise HTTPException(404, 'Member not found')
    db.execute(delete(NightVote).where(NightVote.room_id == room_id, NightVote.account_id == payload.account_id))
    if member.display_name is None: db.delete(member)
    else: db.execute(delete(Account).where(Account.id == member.account_id, Account.guest_until.is_not(None)))
    token = secrets.token_urlsafe(32)
    room.invite_hash = token_digest(token)
    db.commit()
    return {'ok': True, 'invite_token': token}
