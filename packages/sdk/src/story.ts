import { storyPlayer } from './story/host';

export type { StoryOptions, StoryOutcome } from './story/host';

/**
 * Shows a story, lets the player choose, goes on to the stories that the choices lead to, and takes the player to another
 * place when a choice does. It tells the game what was begun, chosen and seen, so do not call `beginStory`, `chooseStory` or
 * `markStorySeen` for it. Resolves when all of it is over, and never rejects because of a story: see `ended` and `error`.
 *
 * The page pauses its own game meanwhile, and must not move the player. After `travel`, put them at its `spot`, tell that to
 * `save.savePosition`, and call `reset(save.place)` of `trackPlaces`. A story that a choice gave as a thing, not as the next
 * one, is in `save.openStories()` afterwards.
 *
 * When the page takes `mount` away, that ends the story as an abort does. A choice that gives nothing, as the game had no open
 * story to finish, is in `ungranted` of the outcome.
 *
 * A story that repeats without end is recorded when it begins, and ends only by `signal`: do not wait for it. Only one story
 * at a time plays in a `mount`; a second call there ends with the error `story_playing`. The player itself is a file of its
 * own that is loaded with the first story, unless the page has defined `<mb-timeline-player>` already.
 */
export const playStory = storyPlayer({ load: () => import('../vendor/mb-timeline-player.js') });
