import { Reveal } from '@/components/shared/Reveal'
import type { MovieDetail } from '@/lib/api'

const paragraphs = (text: string) => text.split(/\n{2,}/).map((part, index) => <p key={index}>{part}</p>)

/** Background and plot. The plot stays closed because it gives the ending away. */
export function FilmStory({ movie }: { movie: MovieDetail }) {
  const { summary, plot, article_url: article } = movie.facts
  if (!summary && !plot) return null
  return <Reveal><section className="film-story" aria-labelledby="story-title">
    <h2 className="film-heading" id="story-title">About the film</h2>
    <div className="film-prose">
      {summary && paragraphs(summary)}
      {plot && <details className="plot-reveal"><summary>Read the plot <span>Contains spoilers</span></summary><div>{paragraphs(plot)}</div></details>}
      {article && <p className="film-credit">Excerpt from <a href={article} rel="noreferrer">Wikipedia</a>, licensed <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license noreferrer">CC BY-SA 4.0</a>.</p>}
    </div>
  </section></Reveal>
}
