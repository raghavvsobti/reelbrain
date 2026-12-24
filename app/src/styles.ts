import type { NoteStyle, Settings } from "./types";

// A style is a prompt that says how a version of a note reads and looks.
// These are the starting ones. People edit them, reset them and add their own.

export const LOOKS: { id: NoteStyle["look"]; name: string }[] = [
  { id: "fun", name: "Playful" },
  { id: "clean", name: "Clean" },
  { id: "magazine", name: "Magazine" },
];

export const DEFAULT_STYLES: NoteStyle[] = [
  {
    id: "kid",
    name: "Fun page",
    about: "A picture, simple words, things to tap and a quiz",
    icon: "color-palette",
    look: "fun",
    prompt: `Make a page a curious 10 year old loves to read and use.
Use short sentences and everyday words. Be friendly, never babyish. When a hard word is needed, use it and explain it right after in a few plain words.
Open with a big, bright picture of the topic. Give the main object a friendly face if that suits it.
Use checklists, flip cards, timers and big numbers where they fit.
If a step uses heat, knives, medicine, money or heavy weights, tell them to do it with a grown-up.
End with a quiz of 2 or 3 questions.`,
  },
  {
    id: "cheat",
    name: "Cheat sheet",
    about: "The whole thing at a glance, numbers first",
    icon: "flash",
    look: "clean",
    prompt: `Make a cheat sheet for a busy adult who knows the basics and needs the facts fast.
Put the numbers, amounts, settings and prices first, in big number tiles or a table.
Use short fragments in place of full sentences. No introduction, no jokes, no picture, no quiz.
Keep it as short as it gets without dropping a fact.`,
  },
  {
    id: "do",
    name: "Do it with me",
    about: "Big steps, a checklist and timers for your hands-on moments",
    icon: "hand-left",
    look: "clean",
    prompt: `Make a page to follow along with while doing the thing: cooking, training, fixing or setting something up.
Start with a checklist of everything needed. Then give the steps in order, one action per step, starting with a verb.
Put the amount, setting or time inside the step where it is used. Add a timer for every step with a time.
Say how to tell a step is done when the note says so. End with common mistakes, if the note has any.`,
  },
  {
    id: "study",
    name: "Study cards",
    about: "Flip cards and a longer quiz to make it stick",
    icon: "school",
    look: "fun",
    prompt: `Make a study page for someone who wants to remember this next month.
Start with the big idea in one sentence and a simple picture of it.
Turn every key fact into a flip card: a question on the front, a short answer on the back. Make 6 to 12 cards.
Finish with a quiz of 5 to 8 questions, from easy to hard. Wrong answers should be believable.
Write for a teenager or an adult, in plain words.`,
  },
  {
    id: "read",
    name: "Magazine",
    about: "A short article that reads well on the sofa",
    icon: "newspaper",
    look: "magazine",
    prompt: `Write a short magazine article for a curious adult.
Open with the most surprising or useful point, not with background. Use flowing paragraphs under clear headings, and few lists.
Explain why each point matters, using only the reasons in the note.
Open with one simple illustration of the topic. Put exact numbers and steps in one table or box near the end, so they are easy to find again. No quiz.`,
  },
];

/** Every style, with the person's own edits applied, then the ones they made. */
export function allStyles(s: Settings): NoteStyle[] {
  return [...DEFAULT_STYLES.map((d) => ({ ...d, ...(s.styleEdits?.[d.id] ?? {}) })), ...(s.customStyles ?? [])];
}

export const findStyle = (s: Settings, id: string) => allStyles(s).find((x) => x.id === id);
export const isBuiltIn = (id: string) => DEFAULT_STYLES.some((d) => d.id === id);
export const autoStyles = (s: Settings) => (s.autoStyles ?? ["kid"]).filter((id) => findStyle(s, id));

/** Asks the AI to rewrite a style prompt. */
export const IMPROVE_PROMPT = `You improve the instructions a person gives to an AI that turns video notes into web pages.
Rewrite their instructions so the result gets better and more consistent. Keep their intent, their language and every wish they state.
Say who the page is for, the tone, what comes first, which parts to use and what to leave out. Be specific. Cut vague words like "nice" or "engaging" and say what to do.
The page builder has these parts: a drawn picture, numbered steps, tick lists, plain lists, big number tiles, flip cards, speech bubbles, fold-out details, countdown timers, tables and quizzes. Mention only the ones that help. Never write HTML, colors or fonts.
If they ask for a change, make that change first.
Return only the new instructions as plain text, 4 to 9 short lines, under 1200 characters. No heading, no quotes, no comments about what you did.`;

export function cleanPrompt(raw: string): string {
  return raw
    .replace(/^```[a-z]*\s*|```\s*$/gi, "")
    .replace(/^\s*["“]|["”]\s*$/g, "")
    .trim()
    .slice(0, 3000);
}
