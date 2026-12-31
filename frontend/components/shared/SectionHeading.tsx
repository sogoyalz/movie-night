import Link from 'next/link'

export function SectionHeading({ title, description, href, action }: { title: string; description?: string; href?: string; action?: string }) {
  return <div className="section-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{href && <Link className="text-action" href={href}>{action ?? 'See more'}</Link>}</div>
}
