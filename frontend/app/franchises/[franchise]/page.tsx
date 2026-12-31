import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'
import { EntityMovieGrid } from '@/components/discovery/EntityMovieGrid'

export async function generateMetadata({ params }: { params: Promise<{ franchise: string }> }): Promise<Metadata> {
  return { title: decodeURIComponent((await params).franchise) }
}

export default async function FranchisePage({ params }: { params: Promise<{ franchise: string }> }) {
  const franchise = decodeURIComponent((await params).franchise)
  return (
    <><PageStill from={{ franchise }} />
    <EntityMovieGrid
      title={franchise}
      description={`Every ${franchise} film in the library, released and upcoming.`}
      browseParams={{ franchise }}
    /></>
  )
}
