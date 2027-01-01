import type { Shot, Move } from './camera'

export type LessonId = 'size' | 'angle' | 'lens' | 'focus' | 'light' | 'grade' | 'framing' | 'shape' | 'movement'
export interface FilmLook { title: string; year: number; still: string; lesson: LessonId; /** What to look for. */ look: string; /** What people criticise, and the other side of it. */ argued?: string }

/** Written for this site. Facts are well documented; `argued` reports what reviewers said, not a verdict. */
export const FILM_LOOKS: Record<string, FilmLook> = {
  'lawrence-of-arabia': { title: 'Lawrence of Arabia', year: 1962, still: 'z30x999Uku15xcFbe5s3hLvQPDl.jpg', lesson: 'size', look: 'A rider arrives from the far edge of the desert. He starts as a dot, and the shot waits while he grows. The wide view makes you feel the distance.' },
  'the-good-the-bad-and-the-ugly': { title: 'The Good, the Bad and the Ugly', year: 1966, still: 'Adrip2Jqzw56KeuV2nAxucKMNXA.jpg', lesson: 'size', look: 'The last standoff jumps between tiny figures in a huge circle and eyes that fill the screen. The tension comes from the jump in size.' },
  'the-third-man': { title: 'The Third Man', year: 1949, still: 'rLLhOCgAjuvlKmjUqVb7P1UAbUI.jpg', lesson: 'angle', look: 'The camera leans again and again, so Vienna never looks level or safe. Hard lamps on wet streets throw shadows bigger than the people.' },
  'rear-window': { title: 'Rear Window', year: 1954, still: 'zGs5tZOlvc9cprdcU6kDOVNpujf.jpg', lesson: 'angle', look: 'Almost everything is seen from one flat, looking across and down at the neighbours. You only know what the man at the window can see.' },
  'the-favourite': { title: 'The Favourite', year: 2018, still: 'iSskYDN193CJfTbSpFfscSwZ9Sx.jpg', lesson: 'lens', look: 'Very wide lenses bend the palace walls. The rooms look enormous, and the people inside them look trapped.' },
  'seven-samurai': { title: 'Seven Samurai', year: 1954, still: 'qvZ91FwMq6O47VViAr8vZNQz3WI.jpg', lesson: 'lens', look: 'Long lenses film the battles from far away. Horses, rain and men are pressed together until there seems to be no way out.' },
  'the-revenant': { title: 'The Revenant', year: 2015, still: 'mNQtUJv1F3u0uSKILFrGjIHqkxx.jpg', lesson: 'lens', look: 'A wide lens held close to the actor keeps his breath and the whole valley in one picture. Nearly all of it was filmed by natural light.' },
  'citizen-kane': { title: 'Citizen Kane', year: 1941, still: '9Y85oA1y6toL2OACXdaC6iTl7eQ.jpg', lesson: 'focus', look: 'A boy plays in the snow outside while his future is signed away indoors. Both are sharp, so you choose where to look.' },
  moonlight: { title: 'Moonlight', year: 2016, still: 'jm1oD3eB08LImSwL1LrzF9AJQ5b.jpg', lesson: 'focus', look: 'The background often melts away behind a face. The world goes quiet and you stay with one person.' },
  'the-godfather': { title: 'The Godfather', year: 1972, still: 'tSPT36ZKlP2WVHJLM4cQPLSzv3b.jpg', lesson: 'light', look: 'The lamps hang overhead, so Don Corleone’s eyes sit in shadow. You cannot read him, and that is his power.' },
  'barry-lyndon': { title: 'Barry Lyndon', year: 1975, still: 'ef6SvWbSfCFlKodJZqpIaTvsRRP.jpg', lesson: 'light', look: 'Some rooms are lit only by candles, filmed with a very fast lens first made for NASA. The slow zooms open each scene out like a painting.' },
  skyfall: { title: 'Skyfall', year: 2012, still: 'wkA622CCN2X0uwpgqYEOnUYEDf5.jpg', lesson: 'light', look: 'The fight in the Shanghai tower is two black shapes against moving signs. All the light is behind them.' },
  'o-brother-where-art-thou': { title: 'O Brother, Where Art Thou?', year: 2000, still: 'rbsm633lnt3hKHEpk7FOt3dy82a.jpg', lesson: 'grade', look: 'It was filmed in a green summer. The leaves were turned dusty gold on a computer, in one of the first films coloured that way from start to finish.' },
  'mad-max-fury-road': { title: 'Mad Max: Fury Road', year: 2015, still: 'uT895WNwm0aIJRtGizcQhrejWUo.jpg', lesson: 'grade', look: 'Burning orange sand under a deep teal sky. The blue night scenes were filmed in daylight and darkened later.' },
  'the-matrix': { title: 'The Matrix', year: 1999, still: 'tlm8UkiQsitc8rSuIAscQDCnP8d.jpg', lesson: 'grade', look: 'Scenes inside the Matrix lean green, and the real world leans blue. The colour tells you where you are before anyone speaks.' },
  traffic: { title: 'Traffic', year: 2000, still: 'nkMgY1XFLWr91najzfvwie8LyYF.jpg', lesson: 'grade', look: 'Three stories, three looks. Mexico is burnt yellow and the politician’s story is cold blue, so you never lose your place.' },
  amelie: { title: 'Amélie', year: 2001, still: '6n53UI4mX9QMfe2S0Pgt8mGebY1.jpg', lesson: 'grade', look: 'Paris in green, red and gold, with almost no plain blue. When one blue thing appears, you see it at once.' },
  'schindlers-list': { title: 'Schindler’s List', year: 1993, still: 'zb6fM1CX41D9rF9hdgclu0peUmy.jpg', lesson: 'grade', look: 'Nearly all of it is black and white. One small red coat is not, and you cannot look away from it.' },
  ida: { title: 'Ida', year: 2013, still: 'c9SvfYLJyai34bafR1AvqD9vAJi.jpg', lesson: 'framing', look: 'Faces sit low in the picture with a great deal of empty space above them. It feels like weight, or like someone watching.' },
  'in-the-mood-for-love': { title: 'In the Mood for Love', year: 2000, still: 'ffQFnAUm2Uu4RU0nijpjPRf9TBT.jpg', lesson: 'framing', look: 'We see the two neighbours through doorways, mirrors and corridors. The frames inside the frame keep them close and apart.' },
  parasite: { title: 'Parasite', year: 2019, still: 'hiKmpZMGZsrkA3cdce8a7Dpos1j.jpg', lesson: 'framing', look: 'Window edges and corners often fall between the two families, like a line that should not be crossed. Watch the stairs too: who is going up, and who is going down.' },
  'the-grand-budapest-hotel': { title: 'The Grand Budapest Hotel', year: 2014, still: '9udCLTxTFl28RxnK8Q05E154ZGa.jpg', lesson: 'shape', look: 'The picture changes shape with the year of the story. The 1930s are almost square, and nearly everything sits dead centre.' },
  mommy: { title: 'Mommy', year: 2014, still: 'dIHezuC3AmylT8mkXQiWSjz2wJR.jpg', lesson: 'shape', look: 'The picture is a tight square around one face at a time. Wait for the moment it opens.' },
  'the-hateful-eight': { title: 'The Hateful Eight', year: 2015, still: 'dqQIgYgP65tAOcgzXzjbqOQ2BV9.jpg', lesson: 'shape', look: 'An extremely wide picture, used mostly inside one cabin. While two people talk, you can keep an eye on everyone else.' },
  jaws: { title: 'Jaws', year: 1975, still: 'i1yf91svRHX45l9BXL8rVFzLoPH.jpg', lesson: 'movement', look: 'On the beach, the chief sees the attack. His face stays the same size while everything behind him rushes away. That is the dolly zoom.' },
  vertigo: { title: 'Vertigo', year: 1958, still: 'rtVwkTqllcmyY4TVOycgVBHppWf.jpg', lesson: 'movement', look: 'The dolly zoom was made for this film, to show what a fear of heights feels like on a staircase.' },
  goodfellas: { title: 'Goodfellas', year: 1990, still: 'gILte6Zd7m1YneIr6MVhh30S9pr.jpg', lesson: 'movement', look: 'One unbroken shot follows a couple through a club’s back door, along the corridors and to the best table. You are charmed along with her.' },
  'children-of-men': { title: 'Children of Men', year: 2006, still: '8Y1S9BtmTOh86irwFo7CJ01YPXF.jpg', lesson: 'movement', look: 'Long handheld shots run through danger without a visible cut. With no cut, there is nowhere to hide.' },
  '1917': { title: '1917', year: 2019, still: '2lBOQK06tltt8SQaswgb8d657Mv.jpg', lesson: 'movement', look: 'It is built to look like one continuous walk, so you never get ahead of the two soldiers. Try to spot where the joins are hidden.' },
  'les-miserables': { title: 'Les Misérables', year: 2012, still: 'bsG8LkZx1ijrcf3fP6AvBlGTxkX.jpg', lesson: 'size', look: 'The songs were sung live, and the camera stays on the singer’s face. “I Dreamed a Dream” is one long close shot.', argued: 'Many reviewers found the close-ups too near and too constant for such a big story. The director said they simply felt more emotional each time.' },
  'quantum-of-solace': { title: 'Quantum of Solace', year: 2008, still: 'uGs5Z7dMguf7kxWubGFcp9EhKcy.jpg', lesson: 'movement', look: 'Watch the opening car chase and ask where each car is. Then compare the opera scene, which is slower and easier to follow.', argued: 'The very fast cutting was widely criticised, because viewers lost track of who was where. Its defenders like the speed and the opera scene.' },
  'solo-a-star-wars-story': { title: 'Solo: A Star Wars Story', year: 2018, still: '7LZ0K4FsALrt7OeNIGOVLNuKQRU.jpg', lesson: 'light', look: 'Smoke, small lamps and deep shadow make this one of the darkest Star Wars films to look at.', argued: 'Some reviewers called it murky. Others loved it, and blamed cinemas with dim projectors. A dark picture depends on the screen you watch it on.' },
  'the-hobbit-an-unexpected-journey': { title: 'The Hobbit: An Unexpected Journey', year: 2012, still: 'e9XpCB9XoTSvek6O7PNvJMhSlIK.jpg', lesson: 'movement', look: 'Some cinemas showed it at 48 pictures a second instead of the usual 24, so movement looked very smooth and very clear.', argued: 'Critics were split. Some said the clarity made sets and costumes look fake, and others enjoyed the detail. Most home versions play at 24.' },
  'bohemian-rhapsody': { title: 'Bohemian Rhapsody', year: 2018, still: 'dcvbs8z0GEXslC1kCT77x19XDeR.jpg', lesson: 'movement', look: 'The Live Aid concert sweeps over the crowd and flies up to the stage. The early scene where the band meets its manager cuts almost without a rest.', argued: 'It won the Oscar for editing, and that meeting scene was mocked for its restless cuts. The editor has said he wishes he could redo it.' },
}

/** Films whose look divided people. */
export const ARGUED = ['les-miserables', 'quantum-of-solace', 'solo-a-star-wars-story', 'the-hobbit-an-unexpected-journey', 'bohemian-rhapsody']

export const stillFor = (look: FilmLook) => `https://image.tmdb.org/t/p/w780/${look.still}`

interface Option { label: string; says: string }
type Settings = { [K in keyof Shot]: { id: LessonId; control: K; options: Record<Shot[K], Option> } }[keyof Shot]
export type Lesson = (Settings | { id: 'movement'; control: 'move'; options: Record<Move, Option> }) & {
  title: string; text: string; /** Where the camera goes first, so that the choice can be seen. */ begin: Partial<Shot>; films: string[]
}

export const LESSONS: Lesson[] = [
  {
    id: 'size', control: 'size', title: 'How close?', films: ['lawrence-of-arabia', 'the-good-the-bad-and-the-ugly'], begin: {},
    text: 'This is the first choice in any shot. Far away, you learn about the place. Up close, you learn about the person.',
    options: {
      wide: { label: 'Wide', says: 'She is small and the street is big. Films often open a scene this way, so you know where you are.' },
      full: { label: 'Full', says: 'Head to toe. Good for clothes, for walking, and for how someone stands.' },
      medium: { label: 'Medium', says: 'From the waist up, about as near as a friend in conversation. Most talking scenes live here.' },
      close: { label: 'Close-up', says: 'Now her face is the whole story. Used rarely it is strong. Used all the time it wears out.' },
      detail: { label: 'Extreme close-up', says: 'One detail and nothing else. It tells you that this matters, so it had better matter.' },
    },
  },
  {
    id: 'angle', control: 'angle', title: 'From how high?', films: ['the-third-man', 'rear-window'], begin: { size: 'full', lens: 'wide-lens' },
    text: 'Watch the line where the ground meets the sky. It always sits at the height of the camera, in every photograph and every film.',
    options: {
      low: { label: 'From below', says: 'The camera is near the ground and she towers over the roofs. Heroes and villains are often filmed like this.' },
      eye: { label: 'Eye level', says: 'You meet her as an equal. It is so normal that you stop noticing the camera.' },
      high: { label: 'From above', says: 'The pavement surrounds her and she looks smaller, more alone, or watched.' },
      tilted: { label: 'Tilted', says: 'The street leans, and something feels wrong before anything happens.' },
    },
  },
  {
    id: 'lens', control: 'lens', title: 'Which lens?', films: ['the-favourite', 'seven-samurai', 'the-revenant'], begin: { size: 'medium', angle: 'eye', focus: 'deep' },
    text: 'She stays the same size in all three. Look at the cinema behind her instead. The camera walks nearer or further to match each lens, and the street stretches or flattens.',
    options: {
      'wide-lens': { label: 'Wide lens', says: 'The camera is right beside her. The street looks deep and the cinema looks far away.' },
      normal: { label: 'Normal lens', says: 'Close to how your own eyes would judge the distance.' },
      long: { label: 'Long lens', says: 'The camera is far down the road. The cinema seems to stand just behind her shoulder.' },
    },
  },
  {
    id: 'focus', control: 'focus', title: 'What is sharp?', films: ['citizen-kane', 'moonlight'], begin: { size: 'medium', lens: 'normal', angle: 'eye' },
    text: 'Your eye goes to whatever is sharp. So focus is a way to point without pointing.',
    options: {
      deep: { label: 'Everything', says: 'You decide where to look. The place counts as much as the person.' },
      person: { label: 'Only her', says: 'The street turns to soft light. It is flattering and intimate, and it hides the place.' },
      street: { label: 'Only the street', says: 'She is still there, but now you wonder what is happening at the cinema door.' },
    },
  },
  {
    id: 'light', control: 'light', title: 'Where is the light?', films: ['the-godfather', 'barry-lyndon', 'skyfall'], begin: { size: 'close', lens: 'normal', angle: 'eye' },
    text: 'Same face, same expression. Only the lamp moves, and yet her mood seems to change.',
    options: {
      front: { label: 'In front', says: 'Soft and even, with few shadows. Friendly and clear. Comedies and adverts like it.' },
      side: { label: 'To one side', says: 'Half of her face is hidden. She looks more serious, as if she is keeping something back.' },
      behind: { label: 'Behind', says: 'A dark shape with a bright edge. Mysterious, or romantic, depending on the music.' },
      below: { label: 'Below', says: 'Light almost never comes from there in life, so it looks wrong. Scary stories use a torch the same way.' },
    },
  },
  {
    id: 'grade', control: 'grade', title: 'What is colour grading?', films: ['o-brother-where-art-thou', 'mad-max-fury-road', 'the-matrix', 'traffic', 'amelie', 'schindlers-list'], begin: { size: 'medium', lens: 'normal', angle: 'eye', light: 'side' },
    text: 'Cameras record a dull picture on purpose, because it keeps more detail. Afterwards a colourist sets how bright, how strong and how warm it looks. That work is the grade. Begin with the first button.',
    options: {
      raw: { label: 'Straight from the camera', says: 'Grey and flat, and nothing is lost in the darks or the lights. Nobody is meant to see this version.' },
      balanced: { label: 'Balanced', says: 'Contrast and colour are back. Her coat is yellow, the night is violet, and skin looks like skin.' },
      warm: { label: 'Warm', says: 'Pushed towards gold. It suggests memory, comfort or heat.' },
      cold: { label: 'Cold', says: 'Pushed towards blue, with the colour turned down. It suggests winter, loneliness or danger.' },
      'teal-orange': { label: 'Teal and orange', says: 'Shadows go teal and skin goes orange. Opposite colours make people stand out, which is why so many big films look like this. Some viewers are tired of it.' },
      faded: { label: 'Washed out', says: 'Weak colour, and blacks that are only dark grey. It can feel old, tired or dreamlike.' },
      mono: { label: 'Black and white', says: 'With no colour, you notice light, shape and faces.' },
    },
  },
  {
    id: 'framing', control: 'framing', title: 'Where does she stand?', films: ['ida', 'in-the-mood-for-love', 'parasite'], begin: { size: 'medium', lens: 'normal', angle: 'eye' },
    text: 'The edges of the picture are a choice too. Empty space says as much as the person does.',
    options: {
      middle: { label: 'In the middle', says: 'Calm, formal, and a little like a portrait. Too much of it can feel stiff.' },
      third: { label: 'A third of the way in', says: 'The everyday choice. The picture feels balanced, and there is room for the place, or for someone to arrive.' },
      edge: { label: 'At the edge', says: 'All that empty space starts to feel like a question. Who is missing?' },
    },
  },
  {
    id: 'shape', control: 'shape', title: 'What shape is the picture?', films: ['the-grand-budapest-hotel', 'mommy', 'the-hateful-eight'], begin: { size: 'full', lens: 'normal', angle: 'eye', framing: 'third' },
    text: 'Black bars do not mean that something was cut off. Somebody chose that shape.',
    options: {
      square: { label: 'Square', says: 'Room for one person and not much else. Rare, and close.' },
      tv: { label: 'Old television', says: 'The shape of early cinema and of old TV sets. Good for faces and for tall rooms.' },
      cinema: { label: 'Cinema', says: 'A little wider than your TV. Comfortable for almost anything.' },
      scope: { label: 'Very wide', says: 'Landscapes, crowds, and two people with a distance between them.' },
    },
  },
  {
    id: 'movement', control: 'move', title: 'Does the camera move?', films: ['jaws', 'vertigo', 'goodfellas', 'children-of-men', '1917'], begin: {},
    text: 'Press one and watch the cinema behind her. A good move has a reason: we learn something, or we feel something.',
    options: {
      push: { label: 'Move closer', says: 'The camera travels towards her and the street slides past. We are leaning in to listen.' },
      zoom: { label: 'Zoom in', says: 'The camera stands still and only the lens changes. The cinema grows as fast as she does, so it feels like being picked out from afar.' },
      vertigo: { label: 'Dolly zoom', says: 'The camera moves one way while the lens goes the other. She stays the same size and the world falls away behind her.' },
      track: { label: 'Slide sideways', says: 'Near things pass quickly and far things slowly. That difference is how a flat screen feels deep.' },
    },
  },
]

export const lessonTitle = (id: LessonId) => LESSONS.find(lesson => lesson.id === id)!.title

/** The current picture in words, for anyone who cannot see it. */
export function describeShot(shot: Shot): string {
  const size = { wide: 'A wide view of a street at dusk, with a woman in a yellow coat standing far off', full: 'A woman in a yellow coat, head to toe, outside a small cinema at dusk', medium: 'A woman in a yellow coat from the waist up, with a cinema behind her', close: 'A close-up of a woman’s face above a yellow collar', detail: 'An extreme close-up of a woman’s eyes' }[shot.size]
  const angle = { low: 'seen from below', eye: 'seen at eye level', high: 'seen from above', tilted: 'with the camera tilted' }[shot.angle]
  const lens = { 'wide-lens': 'a wide lens', normal: 'a normal lens', long: 'a long lens' }[shot.lens]
  const light = { front: 'from the front', side: 'from one side', behind: 'from behind', below: 'from below' }[shot.light]
  const focus = { deep: 'Everything is sharp', person: 'Only she is sharp', street: 'Only the street is sharp' }[shot.focus]
  const grade = { raw: 'the flat colour of an unfinished picture', balanced: 'natural colour', warm: 'warm colour', cold: 'cold colour', 'teal-orange': 'teal and orange colour', faded: 'washed-out colour', mono: 'no colour' }[shot.grade]
  return `${size}, ${angle} through ${lens}. The light comes ${light}. ${focus}, with ${grade}.`
}
