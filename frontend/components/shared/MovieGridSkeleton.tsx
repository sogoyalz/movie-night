import { SlowNote } from './SlowNote'

export function MovieGridSkeleton({ title, count = 8 }: { title: string; count?: number }) {
  return <div aria-busy="true"><p role="status" className="meta">{title}</p><SlowNote /><div className="section-grid skeleton-grid" aria-hidden="true">{Array.from({length:count},(_,i)=><div className="skeleton-film" key={i}><div className="skeleton-art"/><span/><span/></div>)}</div></div>
}
