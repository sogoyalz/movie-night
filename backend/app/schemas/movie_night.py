"""Private room responses; never serialize ORM accounts, invites or raw votes."""
from typing import Annotated, Literal, get_args
from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.schemas.assistant import Genre, Language

State = Literal['lobby', 'voting', 'revealed', 'selected']

class Response(BaseModel):
    model_config = ConfigDict(extra='forbid')

class Ok(Response):
    ok: bool

class RoomIdentity(Response):
    id: str

class Invite(Response):
    invite_token: str

class CreatedRoom(RoomIdentity, Invite):
    pass

class RenewedInvite(Ok, Invite):
    pass

class ListedRoom(RoomIdentity):
    title: str
    state: State
    expired: bool

class RoomList(Response):
    items: list[ListedRoom]

class RoomVersion(Response):
    revision: str
    state: State
    expired: bool

class Member(Response):
    account_id: int
    username: str
    is_guest: bool
    is_host: bool
    complete: bool

class GuestUser(Response):
    id: int
    username: str

class GuestSession(Response):
    """Access to one room. It opens nothing else on the site."""
    room_id: str
    user: GuestUser
    csrf_token: str

class GuestState(Response):
    guest: GuestSession | None

Unsupported = Literal['people', 'titles', 'streaming', 'ratings', 'other']
Year = Annotated[int, Field(ge=1900, le=2100)]

class Limits(Response):
    """Things a person will not compromise on tonight. Shared by requests and storage."""
    avoid: list[Genre] = Field(default_factory=list, max_length=8)
    max_runtime: int | None = Field(None, ge=45, le=600)
    year_from: Year | None = None
    year_to: Year | None = None
    languages: list[Language] = Field(default_factory=list, max_length=5)

    @model_validator(mode='after')
    def ordered_years(self):
        if self.year_from and self.year_to and self.year_from > self.year_to:
            raise ValueError('The first year must come before the last year')
        return self

    @staticmethod
    def genre_names():
        return get_args(Genre)

class Mood(Response):
    """A reading for the person to check. Their own words are never stored or returned."""
    genres: list[Genre] = Field(max_length=5)
    limits: Limits
    unsupported: list[Unsupported]
    understood: bool
    source: Literal['ai', 'rules']

class Preferences(Response):
    genres: list[str]
    favorites: list[int]
    limits: Limits

class Fit(Response):
    score: int | None
    matches: list[str]
    misses: list[str]

class Favorite(Response):
    id: int
    title: str

class Film(Favorite):
    slug: str
    poster_url: str | None
    year: int
    genres: list[str]
    runtime: int | None
    my_fit: Fit

class PersonFit(Response):
    account_id: int
    score: int | None

class Fairness(Response):
    level: Literal['even', 'tilted', 'open']
    lowest: int | None
    gave_most: int | None

class Result(Response):
    movie_id: int
    yes: int
    vetoes: int
    eligible: bool
    top_match: bool
    reason: str
    fairest: bool
    fits: list[PersonFit]
    fairness: Fairness

class RoomDetail(RoomIdentity, RoomVersion):
    title: str
    is_host: bool
    host_ai: bool
    round_id: int
    expires_at: str
    winner_id: int | None
    members: list[Member]
    preferences: Preferences
    favorite_movies: list[Favorite]
    movies: list[Film]
    my_votes: dict[str, Literal['yes', 'pass', 'veto']]
    results: list[Result]
