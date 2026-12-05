// All lesson content. Edit here; the app reads everything from this file.
// Prompts use [square brackets] for the parts you fill in.
window.PAIR_TRACKS = [
  { id: 'core', name: 'Briefing', blurb: 'How to ask so you get something worth reacting to.' },
  { id: 'work', name: 'Design workflow', blurb: 'Where AI fits between research and handoff.' },
  { id: 'judge', name: 'Judgment', blurb: 'When to trust it, when to check it, when to leave it out.' },
  { id: 'life', name: 'Everyday', blurb: 'The same habits, outside of design work.' }
];

window.PAIR_LESSONS = [
  // ---------- Briefing ----------
  {
    id: 'core-1', track: 'core', title: 'Brief it like a freelancer',
    idea: [
      'You would never hand a freelancer one sentence and expect good work. An AI model is in the same position: it knows a great deal in general and nothing about your project. Most disappointing answers are thin briefs coming back to you.',
      'A useful brief covers five things: the situation, the goal, who it is for, the constraints, and the shape you want the answer in. It takes a minute longer to write and saves three rounds of fixing.'
    ],
    compare: {
      weak: 'Write onboarding copy for my app.',
      better: 'I am designing onboarding for a budgeting app aimed at people in their twenties who have never budgeted and feel a bit ashamed about money. Write the copy for three screens: welcome, connect a bank account, set a first goal. Each screen gets a headline under 8 words and one supporting sentence. The tone is a calm friend, never a bank. Avoid the words "simple" and "easy".',
      why: 'The second version names the audience, their feeling, the structure, the length and the tone. There is far less left to guess.'
    },
    tryIt: {
      intro: 'Take something you need this week and brief it properly. Fill in every bracket before you send it.',
      prompt: 'Situation: [what I am working on and where it stands]\nGoal: [what I need from you right now]\nAudience: [who this is for and what they care about]\nConstraints: [length, tone, things to avoid, things that must be included]\nFormat: [how I want the answer laid out]'
    },
    reflect: 'Which of the five parts do you usually skip?',
    keep: 'Situation, goal, audience, constraints, format.'
  },
  {
    id: 'core-2', track: 'core', title: 'Show it an example',
    idea: [
      'Describing a style in adjectives is hard for people and no easier for a model. "Warm but professional" means something different to everyone. One real example carries more than a paragraph of description.',
      'Paste in a piece of writing you like, a past deliverable, or two samples that bracket what you want. Say what you like about each. Then ask for new work that follows the same pattern without copying the content.'
    ],
    compare: {
      weak: 'Write a case study intro. Make it confident but not arrogant.',
      better: 'Here are two case study intros I wrote and still like: [paste]. Notice that both open with the problem in the client\'s words and keep sentences short. Write an intro for my new project in the same voice. Project notes: [paste].',
      why: 'The examples define the voice. The adjectives only gestured at it.'
    },
    tryIt: {
      intro: 'Find one thing you made that sounds like you. Use it as the reference.',
      prompt: 'Here is something I wrote that I think sounds like me:\n\n[paste your example]\n\nFirst, describe what makes this voice distinctive in five bullet points. Then use that voice to write [the new thing], based on these notes: [paste notes].'
    },
    reflect: 'What did the model notice about your voice that you had not put into words?',
    keep: 'One example beats ten adjectives.'
  },
  {
    id: 'core-3', track: 'core', title: 'Ask for a range, not an answer',
    idea: [
      'Asked for one answer, a model gives you the most likely one, which is usually the most ordinary. Asked for a range, it has to spread out, and the spread is where the interesting material is.',
      'Ask for several directions that differ on purpose, and ask for the reasoning behind each. You stay in the designer\'s seat: comparing, choosing, combining.'
    ],
    compare: {
      weak: 'Give me a name for a meal planning feature.',
      better: 'Give me 12 names for a meal planning feature. Make four plain and descriptive, four warm and domestic, and four unexpected. For each, add one line on what it promises the user. Then tell me which three you would test and why.',
      why: 'You get distinct territories to react to, and the model shows its reasoning so you can disagree with it.'
    },
    tryIt: {
      intro: 'Use this on a decision where you currently have one idea and suspect there are better ones.',
      prompt: 'I am working on [the thing]. My current idea is [your idea].\n\nGive me six alternative directions that are clearly different from mine and from each other. For each one: a one-line description, what it is betting on, and what could go wrong. Do not rank them yet.'
    },
    reflect: 'Which direction surprised you, and was it any good?',
    keep: 'Ask for a spread, then do the choosing yourself.'
  },
  {
    id: 'core-4', track: 'core', title: 'Let it interview you',
    idea: [
      'Sometimes you cannot write a good brief because you have not finished thinking. That is a fine moment to hand the questions over. Ask the model to interview you before it produces anything.',
      'Good questions surface the gaps: who decides, what success looks like, what has already been tried. Answer in rough notes. The brief writes itself from your answers, and you have clarified your own thinking on the way.'
    ],
    tryIt: {
      intro: 'Pick a fuzzy project. Answer the questions out loud or in quick notes; do not polish.',
      prompt: 'I want help with [fuzzy project or problem]. Before you suggest anything, interview me. Ask one question at a time, up to eight questions, about the things you would need to know to do this well. After my last answer, write a one-paragraph brief and check it with me.'
    },
    reflect: 'Which question was hardest to answer? That is probably the real problem.',
    keep: 'When the brief will not come, have it ask the questions.'
  },
  {
    id: 'core-5', track: 'core', title: 'Give feedback like a crit',
    idea: [
      'The first response is a first draft. "Make it better" gives the model nothing to work with, in the same way it gives a junior designer nothing. Point at the specific part, say what is wrong, and say what you want instead.',
      'Keep what works. Saying "keep the second paragraph exactly, rewrite the first to open with the user problem" protects the good parts while you fix the weak ones. If a thread has drifted far off course, start a fresh one with a better brief instead of pushing uphill.'
    ],
    compare: {
      weak: 'This is too generic. Try again.',
      better: 'The structure works, keep it. Two problems: the opening line could describe any product, and the tone turns salesy in the third sentence. Rewrite only the opening so it mentions the 20-minute weekly planning session, and cut the superlatives.',
      why: 'It names what stays, what changes, and the direction of the change.'
    },
    tryIt: {
      intro: 'Take any response you were lukewarm about and give it a real critique.',
      prompt: 'Keep: [what is working and should not change]\nChange: [the specific part that is off]\nBecause: [what is wrong with it]\nInstead: [the direction you want]\n\nRevise only what I asked you to change.'
    },
    reflect: 'How many rounds did it take to get to something you would use?',
    keep: 'Keep, change, because, instead.'
  },
  {
    id: 'core-6', track: 'core', title: 'Write your context once',
    idea: [
      'You repeat the same background in every conversation: who you are, what you work on, how you like answers. Write it once and reuse it. Most AI tools have a place for standing instructions or project knowledge; a plain note you paste in works too.',
      'Keep two documents. One about you: role, strengths, how you like feedback, formats you prefer. One per project: the product, the users, the constraints, the decisions already made. Update the project one as things change.'
    ],
    tryIt: {
      intro: 'Draft your "about me" context now. Save the result somewhere you will find it.',
      prompt: 'Help me write a short context note I can reuse at the start of AI conversations. Ask me about: my role and experience, the kind of work I do, how direct I like feedback, the formats I prefer, and anything I never want. Ask one question at a time, then write the note in under 200 words in the first person.'
    },
    reflect: 'Where will you keep this note so that you actually use it?',
    keep: 'One note about you, one note per project.'
  },

  // ---------- Design workflow ----------
  {
    id: 'work-1', track: 'work', title: 'Synthesize research without losing the people',
    idea: [
      'AI is quick at sorting interview notes into themes. It is also quick at smoothing away the odd, specific detail that turns out to be the insight. Use it for the first pass of sorting and keep yourself close to the raw material.',
      'Ask for themes with direct quotes attached and the participant they came from. Then check a sample of those quotes against your notes. A quote you cannot find in the source should be treated as invented until proven otherwise.'
    ],
    tryIt: {
      intro: 'Use notes from a past project, with names and identifying details removed.',
      prompt: 'Below are notes from [number] user interviews about [topic], separated by participant.\n\nGroup what you see into themes. For each theme give: a plain-language name, which participants raised it, and two word-for-word quotes with the participant label. List anything that only one person said in a separate section called "Outliers". Do not paraphrase the quotes.\n\n[paste notes]'
    },
    reflect: 'Did any quote fail to match your notes? What was in the outliers?',
    keep: 'Themes come with quotes, quotes get checked.'
  },
  {
    id: 'work-2', track: 'work', title: 'Widen the idea space early',
    idea: [
      'Early in a project, quantity helps. A model can produce forty rough concepts in the time it takes you to sketch four, and most will be mediocre. That is fine. You are looking for the three that make you think of a fourth.',
      'Give it lenses to force variety: how would this work with no screen, for someone in a hurry, for an expert, as a physical object. Then close the laptop and sketch. The ideas you carry forward should pass through your hand.'
    ],
    tryIt: {
      intro: 'Run this on a current problem, then sketch your three favourites on paper.',
      prompt: 'Design problem: [describe the problem and the user]\n\nGive me 20 rough concepts, one line each. Use these lenses, four concepts per lens: no screen at all, 10 seconds of attention, an expert user, a first-time user, the opposite of what competitors do. Label each concept with its lens.'
    },
    reflect: 'Which lens produced the idea you sketched first?',
    keep: 'Go wide with the machine, then narrow by hand.'
  },
  {
    id: 'work-3', track: 'work', title: 'Get a second pair of eyes',
    idea: [
      'Before a review, show your screen to a model and ask what a critical colleague would say. Many tools can read a screenshot. It will not replace a real crit or a usability test, and it is good at catching the things you have stopped seeing.',
      'Ask it to work against something concrete: a named set of heuristics, the user\'s goal on this screen, an accessibility checklist. Vague requests get vague praise. Ask it to rank issues by how much they would hurt the user.'
    ],
    tryIt: {
      intro: 'Upload a screenshot of work in progress.',
      prompt: 'Attached is a screen from [product]. The user arriving here wants to [their goal]. \n\nCritique it the way a senior designer would in a review. Find the five biggest problems, ordered by how much they get in the way of that goal. For each: what the problem is, where it is on the screen, and one concrete fix. Do not comment on things that are working.'
    },
    reflect: 'Which issue did you already know about and had been avoiding?',
    keep: 'Critique against a goal, ranked by harm.'
  },
  {
    id: 'work-4', track: 'work', title: 'Write interface copy in variants',
    idea: [
      'Interface copy is where a model saves the most time for the least risk. Errors, empty states, button labels and confirmations all benefit from seeing ten options side by side.',
      'Tell it what happened, what the user can do next, and the character limit. Ask for variants along one dimension at a time, such as shorter, warmer or more direct, so you can see what each change costs.'
    ],
    compare: {
      weak: 'Write an error message for a failed upload.',
      better: 'A user tried to upload a profile photo and it failed because the file is over 5 MB. They can pick a smaller file or we can compress it for them. Write six versions of the message: under 90 characters, says what happened and what to do, no apology, no exclamation marks. Vary from most neutral to most friendly.',
      why: 'The model knows the cause, the way out and the rules, so every option is usable.'
    },
    tryIt: {
      intro: 'Pick the worst message in your current product.',
      prompt: 'Rewrite this interface message: "[current message]"\n\nWhat happened: [the cause]\nWhat the user can do next: [the action]\nLimit: [character count]\nVoice: [two or three words]\n\nGive me six versions in a table with a column noting what each one trades off.'
    },
    reflect: 'Which version would you ship, and what did you change before shipping it?',
    keep: 'Say what happened, what to do, and how long it can be.'
  },
  {
    id: 'work-5', track: 'work', title: 'Prototype with real content',
    idea: [
      'Layouts break on real content. Long names, missing photos, a price with six digits, a list with one item or four hundred. A model can generate realistic and awkward sample data in seconds, so there is no reason left to design with placeholder text.',
      'Ask for the range, including the ugly cases. Then put it into your design and see what breaks. Some tools can also turn a described screen into a working prototype; treat that as a sketch you can click through, not as the product.'
    ],
    tryIt: {
      intro: 'Choose one list or card in a current design.',
      prompt: 'I am designing a [component] that shows [what it shows]. Fields: [list the fields].\n\nGenerate 15 realistic sample entries as a table. Include deliberate edge cases: very long and very short values, a missing optional field, non-English names, and one entry that is unusual in a way I might not have planned for. Mark the edge cases.'
    },
    reflect: 'What broke first when you dropped the data in?',
    keep: 'Design against the awkward cases from day one.'
  },
  {
    id: 'work-6', track: 'work', title: 'Hand off the states you forgot',
    idea: [
      'Handoff fails in the gaps: the loading state, the error, the empty list, what happens on a slow connection. A model is a tireless generator of "what about" questions, which makes it a good partner for finding them before engineering does.',
      'Describe the flow and ask what is unspecified. You will get a long list. Some items will not apply. The useful ones become frames in your file or lines in your spec.'
    ],
    tryIt: {
      intro: 'Use a flow you are about to hand off, or one that shipped recently.',
      prompt: 'Here is a flow I am handing off to engineering:\n\n[describe each step, or paste the spec]\n\nList every state and edge case a developer would need a decision on that I have not covered. Group them by step. Include loading, empty, error, partial data, permissions, interruption and accessibility. Phrase each one as a question I can answer in one line.'
    },
    reflect: 'How many of the questions did you not have an answer for?',
    keep: 'Ask what is unspecified before someone else has to.'
  },

  // ---------- Judgment ----------
  {
    id: 'judge-1', track: 'judge', title: 'Know when to leave it out',
    idea: [
      'Some work gets its value from the struggle. Finding the concept, sitting with the research until a pattern appears, deciding what you believe. If a model does that part, you get an output and miss the understanding that was the point.',
      'A workable test: am I trying to get this done, or trying to get better at it? Use AI freely for the first. Be careful with the second. For anything you are still forming taste in, make your own attempt before you look at the model\'s.'
    ],
    tryIt: {
      intro: 'No prompt today. Sort your own week instead.',
      prompt: 'List the tasks on my plate this week:\n[list them]\n\nFor each one, I will mark it as "get it done" or "get better at it". Then tell me, for the "get better at it" tasks only, how I could use you as a sparring partner after I have made my own attempt, without you doing the work for me.'
    },
    reflect: 'Which task this week is worth doing the slow way?',
    keep: 'Get it done, or get better at it? Answer first.'
  },
  {
    id: 'judge-2', track: 'judge', title: 'Check before you trust',
    idea: [
      'Models produce fluent text whether or not it is true. They can invent statistics, quotes, sources and the details of a guideline, and the invented parts read exactly like the real ones. Fluency tells you nothing about accuracy.',
      'Match the checking to the stakes. A name brainstorm needs none. A number in a client deck needs a source you have opened yourself. Anything about law, accessibility standards or a platform\'s current rules needs the primary document. Asking the model how confident it is helps a little; reading the source is what counts.'
    ],
    tryIt: {
      intro: 'Take a factual answer you got recently and audit it.',
      prompt: 'Here is something you (or another AI) told me:\n\n[paste the answer]\n\nBreak it into individual factual claims. For each claim say: how sure you are, what kind of source would confirm it, and what I should search for to check it myself. Flag any claim you would not want me to repeat to a client without checking.'
    },
    reflect: 'Did any claim fall apart when you checked it?',
    keep: 'The higher the stakes, the closer you go to the source.'
  },
  {
    id: 'judge-3', track: 'judge', title: 'Decide what never gets pasted',
    idea: [
      'Anything you paste into a tool leaves your hands. Tools differ on whether they keep it, who can see it and whether it is used for training, and work accounts often have different terms from personal ones. Read the data settings for the tools you use, once, properly.',
      'Then set your own line. Common ones: no unreleased client work in personal accounts, no user research with names attached, nothing covered by an NDA unless the client has agreed to the tool. Removing names and details before you paste is a habit worth building.'
    ],
    tryIt: {
      intro: 'Write your own rules. Add the ones you mean to your rules in My practice.',
      prompt: 'I am a [role] working with [kinds of clients or employer]. The AI tools I use are [list].\n\nHelp me write a short personal policy for what I will and will not share with AI tools. Ask me five questions about my contracts, the data I handle and the accounts I use. Then draft the policy as five to seven plain rules, and list what I should check in each tool\'s settings.'
    },
    reflect: 'What have you pasted in the past that you would not paste now?',
    keep: 'Know each tool\'s data settings and your own line.'
  },
  {
    id: 'judge-4', track: 'judge', title: 'Be straight about whose work it is',
    idea: [
      'Two questions come up with generated work: is it original, and should you say how it was made. Asking for output "in the style of" a living designer or illustrator trades on their name and their living. Describing the qualities you want is both more respectful and more useful.',
      'On disclosure, the practical test is whether the person paying would feel misled if they found out. Check your contracts; some clients restrict AI use or need to own the rights cleanly, and the rules on ownership of generated work vary by country and are still moving. When unsure, say what you used and for what.'
    ],
    tryIt: {
      intro: 'Draft the sentence you would be comfortable sending a client.',
      prompt: 'I use AI tools in my design work for [what you use them for]. I do not use them for [what you keep them out of].\n\nWrite three versions of a short, plain statement I could include in a proposal or say in a kickoff: one sentence, one short paragraph, and one that answers a client who is nervous about it. No defensiveness and no hype.'
    },
    reflect: 'Is there any current project where the client does not know and probably should?',
    keep: 'Describe qualities, not living artists. Disclose if hiding it would feel wrong.'
  },
  {
    id: 'judge-5', track: 'judge', title: 'Look for who is missing',
    idea: [
      'Models learn from what has been written and pictured most, so their defaults lean toward whoever is most represented. Ask for a persona and you tend to get a familiar one. Ask for an image of a professional and notice who appears.',
      'Treat defaults as a draft with a known lean. Ask directly who is missing: which ages, abilities, languages, incomes, devices and circumstances. A generated persona is a guess, and it does not stand in for talking to real people.'
    ],
    tryIt: {
      intro: 'Run this on a persona, a sample dataset or an image set you generated.',
      prompt: 'Here is [a persona / a set of sample users / a description of generated images] for [product]:\n\n[paste]\n\nWho is missing or under-represented? Consider age, disability, language, income, location, device and connection quality, and family situation. For the three most important gaps, describe how the design might fail that person.'
    },
    reflect: 'Which missing person changes a decision you have already made?',
    keep: 'The default has a lean. Ask who it left out.'
  },
  {
    id: 'judge-6', track: 'judge', title: 'Keep your taste in the loop',
    idea: [
      'A model\'s first answer sits near the average of everything it has seen. Averages are competent and forgettable. If everyone starts from the same average, work converges, and your point of view is the thing that keeps yours from doing so.',
      'Two habits help. Write your own opinion down before you ask, even one rough line, so you have something to compare against. And when you accept a suggestion, be able to say why it is right for this project. "It sounded good" is not a reason.'
    ],
    tryIt: {
      intro: 'Use a decision you are in the middle of.',
      prompt: 'Before you respond, here is my own view on [the decision]: [your rough opinion, even one line].\n\nNow argue with it. Tell me where I am probably right, where I might be on autopilot, and one direction that is more distinctive than what I proposed. Do not soften the disagreement.'
    },
    reflect: 'Did you change your mind, and can you say why?',
    keep: 'Write your view first. Accept nothing you cannot defend.'
  },

  // ---------- Everyday ----------
  {
    id: 'life-1', track: 'life', title: 'Turn a brain dump into a week',
    idea: [
      'The useful part of planning is getting everything out of your head. The tedious part is sorting it. Type or dictate everything on your mind, unsorted, and let the model do the sorting.',
      'Tell it your real constraints: fixed meetings, your best hours, what would make the week feel like a good one. Ask it to push back if the list does not fit. A plan that admits you cannot do everything is more useful than one that pretends.'
    ],
    tryIt: {
      intro: 'Do this for the coming week. Dictation makes it faster.',
      prompt: 'Here is everything on my mind for this week, unsorted:\n\n[brain dump]\n\nFixed commitments: [meetings and deadlines]\nMy best focus hours: [when]\n\nSort this into: must happen this week, would be good, can wait, and drop. Then propose a realistic day-by-day plan. If it does not all fit, tell me what you would cut and why.'
    },
    reflect: 'What landed in "drop", and how do you feel about that?',
    keep: 'You dump, it sorts, you decide.'
  },
  {
    id: 'life-2', track: 'life', title: 'Learn something with a tutor',
    idea: [
      'A model is a patient tutor that adjusts to you. The trick is to stop it from lecturing. Tell it what you already know, ask it to explain one step at a time, and have it check your understanding before moving on.',
      'Being quizzed is what makes things stick. Ask it to test you, and to explain again in a different way whenever you get something wrong. For anything you will rely on, confirm the key facts in a second source.'
    ],
    tryIt: {
      intro: 'Pick something adjacent to your work that you have been meaning to understand.',
      prompt: 'I want to understand [topic]. What I already know: [your starting point]. Why I want to learn it: [reason].\n\nTeach me in small steps. After each step, ask me one question to check I have understood, and wait for my answer. If I get it wrong, explain it a different way. Use examples from design where you can.'
    },
    reflect: 'What could you explain to a colleague now that you could not before?',
    keep: 'One step, one question, then the next step.'
  },
  {
    id: 'life-3', track: 'life', title: 'Draft the hard message',
    idea: [
      'Saying no to a client, asking for a raise, giving difficult feedback. The hard part is usually starting. A model can get a draft on the page and show you the same message at three temperatures.',
      'Tell it the relationship, what you want to happen, and what you are worried about. Then rewrite the result in your own words. People can tell when a message was not written by the person who sent it, and for personal messages your own voice matters more than polish.'
    ],
    tryIt: {
      intro: 'Use a message you have been putting off.',
      prompt: 'I need to write to [who, and my relationship to them] about [the situation]. What I want to happen: [outcome]. What I am worried about: [the risk].\n\nWrite three versions: direct, warm, and brief. Keep each under 120 words. Then tell me which you would send and what you would be careful about.'
    },
    reflect: 'How much of the draft survived after you put it in your own words?',
    keep: 'Let it start the draft. You finish it.'
  },
  {
    id: 'life-4', track: 'life', title: 'Stress-test a decision',
    idea: [
      'Models tend to agree with whoever is asking. Ask "is this a good idea" and you will usually hear yes. To get anything useful you have to ask for the case against.',
      'Two framings work well. Ask it to argue the opposite position as strongly as it can. Or ask it to imagine the decision failed a year from now and explain why. Neither makes the decision for you. Both show you what you were not looking at.'
    ],
    tryIt: {
      intro: 'Use a real decision, large or small.',
      prompt: 'I am leaning toward [the decision]. My reasons: [why].\n\nDo two things. First, make the strongest honest case against it. Second, imagine it is a year from now and this went badly: give me the three most likely reasons. Finish with the questions I should answer before I commit. Do not tell me what to choose.'
    },
    reflect: 'What did the case against bring up that you had been avoiding?',
    keep: 'Ask for the case against, never for approval.'
  },
  {
    id: 'life-5', track: 'life', title: 'Walk into meetings prepared',
    idea: [
      'Ten minutes of preparation changes a meeting. Give a model the agenda, the background and who will be there, and ask what questions are likely and where the disagreement will be.',
      'Afterwards, paste in your rough notes and ask for decisions, owners and open questions. Read the summary against your memory before you send it; a confident summary of something that was not decided causes real trouble. And check that you are allowed to share the meeting\'s content with the tool at all.'
    ],
    tryIt: {
      intro: 'Use your next meeting that matters.',
      prompt: 'I have a meeting about [topic] with [roles of the people attending]. Background: [what has happened so far]. What I want out of it: [your goal].\n\nGive me: the three questions I am most likely to be asked with a short answer to each, the point where people are most likely to disagree, and one question I should ask that would move things forward.'
    },
    reflect: 'Did the question it predicted actually come up?',
    keep: 'Prepare the likely questions. Check summaries before sending.'
  },
  {
    id: 'life-6', track: 'life', title: 'Review your week',
    idea: [
      'A short weekly review is where a practice improves. What worked with AI this week, what wasted time, what would you do differently. Without it you keep the same three habits forever.',
      'Keep a running note of prompts that worked and paste them in at the end of the week. Ask what patterns it sees. Then update your context note and your own rules. That loop is the whole method: try, notice, adjust.'
    ],
    tryIt: {
      intro: 'Do this at the end of the week. Your notes in My practice are a good source.',
      prompt: 'Here is how I used AI this week, including what worked and what did not:\n\n[paste your notes]\n\nWhat patterns do you see? Tell me: one habit to keep, one to drop, one thing I did by hand that I could hand over, and one thing I handed over that I should probably do myself. Then suggest one small experiment for next week.'
    },
    reflect: 'What is your one experiment for next week?',
    keep: 'Try, notice, adjust. Every week.'
  }
];
