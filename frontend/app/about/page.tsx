import Link from 'next/link'
import Image from 'next/image'

export default function AboutPage() {
  return <main className="page-shell"><section className="panel">
    <h1>Good films. Clear information.</h1>
    <p>Movie Night helps you explore films, keep a private watchlist and choose a movie with friends.</p>
    <h2>Sources and credits</h2>
    <p>The film library comes from <a href="https://www.wikidata.org/" rel="noreferrer">Wikidata</a>, whose structured data is in the public domain (CC0). Film introductions and plots are excerpts from <a href="https://en.wikipedia.org/" rel="noreferrer">Wikipedia</a>, used under <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer">CC BY-SA 4.0</a> and linked to the article on each film page. When a film has no photo, the app draws its own artwork from the film’s genre and year. Those drawings are not official posters.</p>
    <p>Photos and short biographies of actors and crew come from Wikipedia and <a href="https://commons.wikimedia.org/" rel="noreferrer">Wikimedia Commons</a>. Each person’s page links to the photo’s author and licence.</p>
    <a href="https://www.themoviedb.org/" rel="noreferrer"><Image src="/tmdb-logo.svg" alt="The Movie Database" width={150} height={20} style={{height:'auto'}} /></a>
    <p>Some descriptions, posters and film photos come from <a href="https://www.themoviedb.org/" rel="noreferrer">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    <p>Optional ratings and reported box office come from <a href="https://www.omdbapi.com/" rel="noreferrer">OMDb</a>. Trailer observations come from YouTube when that provider is configured. Watch-provider availability data from TMDB is supplied by JustWatch. Availability varies by region and date; provider names in the catalog do not guarantee you can stream a title.</p>
    <p><a href="https://www.justwatch.com/" rel="noreferrer">Check regional availability on JustWatch</a> · <a href="https://www.themoviedb.org/about/logos-attribution" rel="noreferrer">TMDB logos and attribution</a></p>
    <h2>The Group Night host</h2>
    <p>The host turns your message into genres, limits and years for you to check. When AI reading is on, only that message is sent to Cloudflare Workers AI. The AI never sees your name, your votes or the film library, and it never chooses a film. Films are ranked by published rules: everyone’s limits first, then a score that counts the least happy person as well as the average.</p>
    <h2>Estimates</h2>
    <p> Attention scores and revenue estimates are labeled separately from sourced observations. Forecasts are experimental and are not validated predictions.</p>
    <h2>Your account</h2>
    <p>Your watchlist and recommendation preferences belong to your account. Movie-night members can see member names and room progress; votes remain private until the reveal. Rooms expire after 24 hours.</p>
    <p>The films you open and your past searches are listed on the <Link href="/history">History</Link> page. That list is kept in your browser, not in your account, and you can clear it there.</p>
    <p>You can change your password, sign out other browsers, download your data and permanently delete your account in <Link href="/account-security">Account security</Link>. Deletion also removes rooms you host. Backups may retain earlier copies until the operator’s backup retention period ends. Recovery must reapply account deletions before the service resumes.</p>
    <p>Save a recovery code after creating your account. Without a saved code, the app cannot recover a forgotten password.</p>
    <p><Link href="/movies" className="cta-button">Explore the library</Link></p>
  </section></main>
}
