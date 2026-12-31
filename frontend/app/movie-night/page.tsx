'use client'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { isAxiosError } from 'axios'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Users, Check, Minus, Ban } from 'lucide-react'
import { GUEST_KEY, lostAccess, useGuest, useLiveRoom, useRoom, type Guest, type Limits, type Mood, type Preferences, type Room } from '@/lib/movie-night'
import { api, movieApi } from '@/lib/api'
import { useAccount, csrfHeaders, accountError, type AuthState } from '@/lib/account'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { MoodHost, LimitsEditor } from '@/components/night/MoodHost'
import { FairnessView, OwnFit } from '@/components/night/FairnessView'
import { GuestJoin } from '@/components/night/GuestJoin'
import { InviteShare } from '@/components/night/InviteShare'
import { RevealStage } from '@/components/night/RevealStage'

const genres=['Action','Adventure','Animation','Comedy','Crime','Documentary','Drama','Family','Fantasy','History','Horror','Music','Mystery','Romance','Science Fiction','Thriller','War','Western']

function subscribeUrl(callback:()=>void){window.addEventListener('popstate',callback);window.addEventListener('hashchange',callback);return()=>{window.removeEventListener('popstate',callback);window.removeEventListener('hashchange',callback)}}

export default function MovieNightPage(){
  const account=useAccount()
  const guest=useGuest()
  if(account.isPending||guest.isPending)return <main className="page-shell"><p role="status">Opening movie night…</p></main>
  if(account.isError)return <main className="page-shell"><p role="alert">Could not load your account.</p><button className="cta-button" onClick={()=>account.refetch()}>Retry</button></main>
  if(guest.data===undefined)return <main className="page-shell"><p role="alert">Could not check your room.</p><button className="cta-button" onClick={()=>guest.refetch()}>Retry</button></main>
  return <NightWorkspace key={account.data?.user.id??'guest'} account={account.data??null} guest={guest.data}/>
}
function NightWorkspace({account,guest}:{account:AuthState|null;guest:Guest|null}){
  const client=useQueryClient()
  const mounted=useRef(true)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
  const location=useSyncExternalStore(subscribeUrl,()=>window.location.search+window.location.hash,()=> '')
  const roomId=new URLSearchParams(location.split('#')[0]).get('room')??''
  const invite=new URLSearchParams(location.split('#')[1]??'').get('invite')??''
  // A guest acts under their room name in that one room, even after signing in elsewhere.
  const auth=roomId&&guest?.room_id===roomId?guest:account
  const signIn=`/watchlist#returnTo=${encodeURIComponent(`/movie-night${location}`)}`
  const [share,setShare]=useState('')
  const [title,setTitle]=useState('Friday movie night')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const rooms=useQuery({queryKey:['movie-nights',account?.user.id],enabled:!!account,queryFn:async()=>(await api.get<{items:{id:string;title:string;state:string;expired:boolean}[]}>('/api/movie-nights')).data})
  const room=useRoom(auth?.user.id,roomId)
  function open(id:string){setShare('');setNotice('');setError('');window.history.replaceState(null,'',id?`/movie-night?room=${encodeURIComponent(id)}`:'/movie-night');window.dispatchEvent(new PopStateEvent('popstate'))}
  function shareToken(token:string){setShare(`${window.location.origin}/movie-night#invite=${encodeURIComponent(token)}`)}
  async function act(path:string,payload:unknown={},method:'post'|'put'='post'){
    if(!auth||busy)return
    const actionLocation=window.location.href
    const stillCurrent=()=>mounted.current&&window.location.href===actionLocation
    setBusy(true);setError('');setNotice('')
    try{
      const response=await api[method](path,payload,{headers:csrfHeaders(auth)})
      await client.invalidateQueries({queryKey:['movie-night']})
      await client.invalidateQueries({queryKey:['movie-nights']})
      // A completed write still refreshes data, but its receipt belongs to its original view.
      return stillCurrent()?response.data:undefined
    }catch(e){
      if(stillCurrent())setError(accountError(e))
      if(isAxiosError(e)&&e.response?.status===409)await client.invalidateQueries({queryKey:['movie-night']})
    }finally{if(mounted.current)setBusy(false)}
  }
  const data=lostAccess(room.error)?undefined:room.data
  const live=useLiveRoom(auth?.user.id,roomId,!!data&&!data.expired&&data.state!=='selected')
  const frozen=busy||!!data?.expired
  const complete=data?.members.every(m=>m.complete)
  return <main className="page-shell night-page">
    <header className="night-heading"><div><h1>Good films. Better company.</h1><p className="subtle">Pick something everyone wants to watch. Invite, vote privately, and reveal your group’s favourites.</p></div><div className="night-steps"><span>Gather your people</span><span>Vote without the pressure</span><span>Make it a movie night</span></div></header>
    {!auth?<>
      {invite?<GuestJoin invite={invite} signIn={signIn} onJoined={joined=>{client.setQueryData(GUEST_KEY,joined);open(joined.room_id)}}/>
        :<section className="panel"><h2>Bring your people together</h2><p>Sign in to host a room or open one of yours. Friends you invite can join with just a name.</p><Link className="cta-button" href={signIn}>Sign in</Link></section>}
      {guest&&!invite&&roomId!==guest.room_id&&<section className="panel"><h2>Welcome back, {guest.user.username}</h2><p>You joined a movie night as a guest.</p><button className="cta-button secondary-button" onClick={()=>open(guest.room_id)}>Return to your room</button></section>}
    </>:<>
      {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
      {invite&&<section className="panel night-invite"><h2>You’re invited</h2><p>Join with your account. Invitations expire after 24 hours; new guests cannot join once voting starts.</p><button className="cta-button" disabled={busy} onClick={async()=>{const result=await act('/api/movie-nights/join',{token:invite});if(result){if(guest?.room_id===result.id)client.setQueryData(GUEST_KEY,null);open(result.id)}}}>Join movie night</button></section>}
      {!roomId&&!invite&&<div className="night-start"><section className="panel"><h2>Host a movie night</h2><form className="account-form" onSubmit={async e=>{e.preventDefault();const result=await act('/api/movie-nights',{title});if(result){open(result.id);shareToken(result.invite_token)}}}><label htmlFor="night-title">Room name</label><input className="search-input" id="night-title" value={title} onChange={e=>setTitle(e.target.value)} required maxLength={80}/><button className="cta-button" disabled={busy}>Create room</button></form><p className="meta">2–8 people · Eight-film shortlist · 24-hour room</p></section><section className="panel"><h2>Your rooms</h2>{rooms.isPending&&<p role="status">Loading rooms…</p>}{rooms.isError&&<p role="alert">Could not load your rooms. <button onClick={()=>rooms.refetch()}>Retry</button></p>}{rooms.data?.items.length===0&&<p className="subtle">Your next movie night starts here.</p>}{rooms.data?.items.map(r=><button className="night-room-link" key={r.id} onClick={()=>open(r.id)}>{r.title}<span>{r.expired?'Expired':r.state}</span></button>)}</section></div>}
      {roomId&&<>
        {account&&<button className="night-back" onClick={()=>open('')}>← All rooms</button>}
        {room.isPending&&<p role="status">Loading room…</p>}{room.isError&&<p role="alert">{accountError(room.error)} <button onClick={()=>room.refetch()}>Retry</button></p>}
        {data&&<><section className="panel night-room-head"><div><span className="page-count">{data.expired?"Expired":data.state.charAt(0).toUpperCase()+data.state.slice(1)}</span><h2>{data.title}</h2>{data.state!=='lobby'&&<p className="meta">Round {data.round_id}</p>}<p className="meta">{data.members.length}/8 people · Room closes {new Date(data.expires_at).toLocaleString()}</p>{!data.expired&&data.state!=='selected'&&<p className="night-live" data-off={!live.connected||undefined}>{live.connected?'Live: changes appear as they happen':'Reconnecting. Your saved choices are safe.'}</p>}<p role="status" className="night-news">{live.news?.text}</p></div><div className="night-people">{data.members.map(m=><span key={m.account_id} data-new={live.news?.joined.includes(m.account_id)||undefined}>{m.username}{m.is_host?' · host':m.is_guest?' · guest':''}{data.state==='voting'?(m.complete?' · ready':' · voting'):''}</span>)}</div></section>
        {data.expired?<p role="status">This room has expired. Its results are read-only. Create a new room to plan another night.</p>:<>
        {data.state==='lobby'&&<>
          {data.is_host&&<section className="night-invite panel"><h3>Invite your friends</h3><p className="meta">Anyone with the link or code can join while the lobby is open. They only need a name.</p>{share?<InviteShare key={share} link={share}/>:<button className="cta-button secondary-button" disabled={busy} onClick={async()=>{const result=await act(`/api/movie-nights/${roomId}/invite`);if(result)shareToken(result.invite_token)}}>Create new invite link</button>}<p className="meta">Creating a new link invalidates previous links. Existing members stay in the room.</p></section>}
          <PreferencesEditor key={`${roomId}:${data.round_id}`} data={data} busy={busy} onRead={(message,useAi)=>act(`/api/movie-nights/${roomId}/mood`,{message,use_ai:useAi})} onSave={async p=>{const result=await act(`/api/movie-nights/${roomId}/preferences`,p,'put');if(result)setNotice('Your preferences are saved.');return !!result}} onStart={async()=>{await act(`/api/movie-nights/${roomId}/start`)}}/>
          {data.is_host&&<section className="panel"><h3>Manage your group</h3><p className="meta">Remove anyone who cannot join this round. Removing a member also replaces the invite link.</p>{data.members.filter(m=>!m.is_host).map(m=><button className="cta-button secondary-button" key={m.account_id} disabled={busy} onClick={async()=>{const result=await act(`/api/movie-nights/${roomId}/remove-member`,{account_id:m.account_id});if(result)shareToken(result.invite_token)}}>Remove {m.username} from room</button>)}</section>}
        </>}
        {data.state==='voting'&&<section><h2>Your private ballot</h2><p className="subtle">Yes means you’d watch it. Pass is neutral. A single veto excludes a film. Choose one on every card; you can change votes until the reveal.</p><div className="night-films">{data.movies.map(movie=><article className="night-film" key={movie.id}><Link href={`/movies/${movie.slug}`}><MovieArtwork src={movie.poster_url} title={movie.title} genres={movie.genres} year={movie.year}/><h3>{movie.title}</h3></Link><p className="meta">{movie.year}{movie.runtime?`, ${movie.runtime} min`:''}</p><OwnFit fit={movie.my_fit}/><div className="night-votes" role="group" aria-label={`Vote on ${movie.title}`}>{([{value:'yes',label:'Yes',icon:Check},{value:'pass',label:'Pass',icon:Minus},{value:'veto',label:'Veto',icon:Ban}] as const).map(({value,label,icon:Icon})=><button key={value} aria-pressed={data.my_votes[movie.id]===value} disabled={frozen} onClick={()=>act(`/api/movie-nights/${roomId}/vote`,{movie_id:movie.id,choice:value,round_id:data.round_id},'put')}><Icon size={14}/>{label}</button>)}</div></article>)}</div><div className="night-stage-action"><p role="status">{data.members.filter(m=>m.complete).length} of {data.members.length} ballots complete. Only completion status is shared.</p>{data.is_host&&<button className="cta-button" disabled={frozen||!complete} onClick={()=>act(`/api/movie-nights/${roomId}/reveal`)}>Reveal group matches</button>}</div></section>}
        </>}
        {data.state==='selected'&&data.results.filter(r=>r.movie_id===data.winner_id).map(result=>{const movie=data.movies.find(m=>m.id===result.movie_id);return movie&&<RevealStage key={movie.id} movie={movie} result={result} members={data.members}/>})}
        {data.state==='revealed'&&<section><h2>Your group matches</h2><p className="subtle">Most yes votes wins among films with no veto. When films tie, the host chooses. Fit scores come from everyone’s tastes and limits, not their votes.</p>{data.results.every(r=>!r.eligible)&&<p role="status">Every film was vetoed. There is no winner—ask the host to return to the lobby and adjust the group’s preferences.</p>}<div className="night-films night-results">{data.results.map((result,index)=>{const movie=data.movies.find(m=>m.id===result.movie_id);return movie&&<article className="night-film" key={movie.id} style={{'--turn':index} as CSSProperties} data-out={!result.eligible||undefined}><Link href={`/movies/${movie.slug}`}><MovieArtwork src={movie.poster_url} title={movie.title} genres={movie.genres} year={movie.year}/><h3>{movie.title}</h3></Link>{result.top_match&&<p className="night-badge">{result.fairest?'Top match, and the fairest':'Top match'}</p>}<p className="meta">{result.reason}</p>{result.top_match&&<FairnessView result={result} members={data.members}/>}{data.is_host&&result.top_match&&<button className="cta-button" disabled={frozen} onClick={()=>act(`/api/movie-nights/${roomId}/select`,{movie_id:movie.id})}>Choose {movie.title}</button>}</article>})}</div></section>}
        {!data.expired&&data.is_host&&['voting','revealed'].includes(data.state)&&<section className="panel"><h3>Someone cannot finish?</h3><p className="meta">Return to the lobby to adjust the group and preferences. This clears all ballots and replaces the invitation. Everyone votes again.</p><button className="cta-button secondary-button" disabled={busy} onClick={async()=>{const result=await act(`/api/movie-nights/${roomId}/restart`,{round_id:data.round_id});if(result){shareToken(result.invite_token);setNotice('Round cleared. Adjust your group, then start again.')}}}>Return to lobby and clear votes</button></section>}
        </>}
      </>}
    </>}
  </main>
}
function PreferencesEditor({data,busy,onRead,onSave,onStart}:{data:Room;busy:boolean;onRead:(message:string,useAi:boolean)=>Promise<Mood|undefined>;onSave:(p:Preferences)=>Promise<boolean>;onStart:()=>Promise<void>}){
  const [selected,setSelected]=useState(data.preferences.genres)
  const [favorites,setFavorites]=useState(data.favorite_movies)
  const [limits,setLimits]=useState(data.preferences.limits)
  const [saving,setSaving]=useState(false)
  const settled=(value:Limits)=>JSON.stringify({...value,avoid:[...value.avoid].sort(),languages:[...value.languages].sort()})
  const dirty=settled(limits)!==settled(data.preferences.limits)||JSON.stringify([...selected].sort())!==JSON.stringify([...data.preferences.genres].sort())||JSON.stringify(favorites.map(f=>f.id).sort((a,b)=>a-b))!==JSON.stringify([...data.preferences.favorites].sort((a,b)=>a-b))
  async function save(start=false){
    if(saving||busy)return
    setSaving(true)
    try{if(await onSave({genres:selected,favorites:favorites.map(f=>f.id),limits:{...limits}})){if(start)await onStart()}}finally{setSaving(false)}
  }
  const locked=busy||saving
  const [search,setSearch]=useState('')
  const [term,setTerm]=useState('')
  const suggestions=useQuery({queryKey:['night-favorite-search',term],enabled:term.length>=2,queryFn:()=>movieApi.searchSuggestions(term)})
  return <section className="panel night-preferences"><h2>Your taste for tonight</h2><p className="meta">Everything here is optional. Your choices and votes stay private. After the reveal, the group sees how well each film fits you as a percentage, not why.</p><MoodHost aiAvailable={data.host_ai} disabled={locked} onRead={async(message,useAi)=>{const mood=await onRead(message,useAi);if(mood?.understood){setSelected(mood.genres);setLimits(mood.limits)}return mood}}/><fieldset disabled={locked}><legend>Genres you’d enjoy (up to five)</legend><div className="night-genres">{genres.map(genre=><label key={genre}><input type="checkbox" checked={selected.includes(genre)} disabled={!selected.includes(genre)&&selected.length>=5} onChange={()=>{setSelected(selected.includes(genre)?selected.filter(g=>g!==genre):[...selected,genre]);setLimits({...limits,avoid:limits.avoid.filter(g=>g!==genre)})}}/>{genre}</label>)}</div></fieldset><LimitsEditor genres={genres} limits={limits} onChange={next=>{setLimits(next);setSelected(selected.filter(g=>!next.avoid.includes(g)))}}/><form className="night-favorite-search" onSubmit={e=>{e.preventDefault();setTerm(search.trim())}}><label htmlFor="night-favorite">Favourite film</label><input className="search-input" id="night-favorite" value={search} onChange={e=>setSearch(e.target.value)} minLength={2} maxLength={100}/><button className="cta-button secondary-button" disabled={busy}>Find film</button></form>{suggestions.isFetching&&<p role="status">Searching…</p>}{suggestions.isError&&<p role="alert">Search failed. Try again.</p>}{suggestions.data?.filter(m=>m.release_date.slice(0,10)<=new Date().toISOString().slice(0,10)&&!favorites.some(f=>f.id===m.id)).map(movie=><button className="night-room-link" key={movie.id} disabled={busy||favorites.length>=5} onClick={()=>{setFavorites([...favorites,{id:movie.id,title:movie.title}]);setTerm('');setSearch('')}}>Add {movie.title}</button>)}<div className="night-people">{favorites.map(f=><button key={f.id} disabled={busy} onClick={()=>setFavorites(favorites.filter(v=>v.id!==f.id))}>Remove {f.title} ×</button>)}</div><p role="status">{dirty?'You have unsaved preferences.': 'Preferences match the saved choices.'}</p><button className="cta-button" disabled={locked} onClick={()=>save()}>Save my preferences</button><div className="night-stage-action"><p className="subtle">Starting saves your choices and freezes membership and preferences. Ask everyone to save their choices before starting.</p>{data.is_host?<button className="cta-button" disabled={locked||data.members.length<2} onClick={()=>save(true)}>Start private voting</button>:<p>Waiting for the host to start voting.</p>}</div></section>
}
