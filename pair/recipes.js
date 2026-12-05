// Playbook recipes. Edit here; the app reads everything from this file.
// Prompts use [square brackets] for the parts you fill in.
window.PAIR_STAGES = ['Research', 'Ideas', 'Critique', 'Writing', 'Handoff', 'Life'];

window.PAIR_RECIPES = [
  {
    id: 'r-discussion-guide', stage: 'Research', title: 'Draft an interview guide',
    when: 'You have a research question and a blank page.',
    prompt: 'I am interviewing [who] to learn [research question]. Sessions are [length] minutes.\n\nDraft a discussion guide: a warm-up, four to five main topics with open questions, and follow-up probes for each. Flag any question that is leading or that asks people to predict their own behaviour, and offer a better version.',
    check: 'Read every question aloud. Cut any that push toward the answer you hope for.'
  },
  {
    id: 'r-themes', stage: 'Research', title: 'Sort notes into themes with quotes',
    when: 'You have raw interview notes and need a first pass.',
    prompt: 'Below are notes from [number] interviews about [topic], separated by participant.\n\nGroup them into themes. For each: a plain name, who raised it, and two word-for-word quotes with participant labels. Put anything only one person said under "Outliers". Do not paraphrase quotes.\n\n[paste notes with names removed]',
    check: 'Spot-check quotes against your notes. Remove names and identifying details before pasting.'
  },
  {
    id: 'r-competitors', stage: 'Research', title: 'Compare how others solve it',
    when: 'You want a structured look at existing approaches.',
    prompt: 'Here are my own notes and screenshots from [number] products that handle [task]:\n\n[paste notes or attach screenshots]\n\nCompare them in a table: how each one handles [step 1], [step 2] and [step 3], what each is optimising for, and where a user would likely struggle. Only use what is in my notes; say so if something is missing.',
    check: 'Supply the evidence yourself. A model\'s memory of a product\'s current interface is often out of date.'
  },
  {
    id: 'r-hmw', stage: 'Ideas', title: 'Reframe the problem',
    when: 'The problem statement feels too narrow or too obvious.',
    prompt: 'Problem as I currently see it: [problem statement]. User: [who].\n\nRewrite it as ten "how might we" questions that each frame the problem differently: broader, narrower, from another person\'s point of view, removing a constraint, reversing the assumption. Say which framing you think opens up the most room.',
    check: 'Pick the framing that matches what you heard in research, not the cleverest one.'
  },
  {
    id: 'r-concepts', stage: 'Ideas', title: 'Twenty rough concepts through five lenses',
    when: 'You have one idea and want a wider field.',
    prompt: 'Design problem: [problem and user].\n\nGive me 20 one-line concepts, four for each lens: no screen, 10 seconds of attention, an expert, a first-timer, the opposite of the usual approach. Label each with its lens.',
    check: 'Sketch your top three by hand before going further.'
  },
  {
    id: 'r-names', stage: 'Ideas', title: 'Name a feature',
    when: 'You need naming options with reasoning.',
    prompt: 'I need a name for [feature], which lets people [what it does]. Product voice: [two or three words].\n\nGive me 12 names: four plain, four warm, four unexpected. Add one line on what each promises. Tell me which three you would test.',
    check: 'Search for existing products and trademarks before you fall for one.'
  },
  {
    id: 'r-screen-crit', stage: 'Critique', title: 'Critique a screen against its goal',
    when: 'Before a review, or when you have stared at it too long.',
    prompt: 'Attached is a screen from [product]. The user here wants to [goal].\n\nFind the five biggest problems, ordered by how much they block that goal. For each: the problem, where it is, and one fix. Skip what is working.',
    check: 'This catches obvious issues. It does not replace watching a real person use it.'
  },
  {
    id: 'r-a11y', stage: 'Critique', title: 'First-pass accessibility review',
    when: 'You want likely accessibility issues flagged early.',
    prompt: 'Attached is [a screen / a component spec]. Review it for likely accessibility problems: contrast, text size, touch target size, focus order, reliance on colour alone, missing labels, and motion. For each issue say what to check and how to test it properly.',
    check: 'Measure contrast and test with a keyboard and a screen reader yourself. Confirm requirements in the current WCAG text.'
  },
  {
    id: 'r-devils', stage: 'Critique', title: 'Argue against my design decision',
    when: 'You are confident and want to know if you should be.',
    prompt: 'I decided to [design decision] because [reasons].\n\nMake the strongest honest case against it, as a sceptical stakeholder would. Then tell me what evidence would settle it either way.',
    check: 'Models lean toward agreeing with you. Asking for the case against corrects for that.'
  },
  {
    id: 'r-microcopy', stage: 'Writing', title: 'Rewrite an interface message',
    when: 'An error, empty state or confirmation reads badly.',
    prompt: 'Rewrite: "[current message]"\n\nWhat happened: [cause]\nWhat the user can do: [action]\nLimit: [characters]\nVoice: [two or three words]\n\nSix versions in a table, with what each one trades off.',
    check: 'Check the final version at its real size, in the real component.'
  },
  {
    id: 'r-case-study', stage: 'Writing', title: 'Outline a case study',
    when: 'The project is done and the portfolio piece is not.',
    prompt: 'Here are my rough notes on a project: [paste notes: the problem, my role, what I did, what changed].\n\nInterview me with up to six questions to fill the gaps, especially on decisions I made and what resulted. Then outline a case study that leads with the problem and my decisions, not the process steps.',
    check: 'Write the final text yourself. Confirm you are allowed to show the work and the numbers.'
  },
  {
    id: 'r-rationale', stage: 'Writing', title: 'Explain a design decision to stakeholders',
    when: 'You need to present a choice to people who are not designers.',
    prompt: 'I need to explain to [audience and what they care about] why we chose [decision] over [alternative]. Evidence I have: [research, data, constraints].\n\nWrite a short rationale: the user problem, the options considered, why this one, what we give up, and how we will know if it is working. Under 200 words, no design jargon.',
    check: 'Every claim should trace to evidence you actually have.'
  },
  {
    id: 'r-edge-cases', stage: 'Handoff', title: 'Find the missing states',
    when: 'Before handing a flow to engineering.',
    prompt: 'Here is a flow I am handing off:\n\n[describe steps or paste spec]\n\nList every state and edge case that needs a decision and is not covered: loading, empty, error, partial data, permissions, interruption, accessibility. Group by step. Phrase each as a question I can answer in one line.',
    check: 'Some items will not apply. Answer the ones that do in the file itself.'
  },
  {
    id: 'r-sample-data', stage: 'Handoff', title: 'Realistic sample content',
    when: 'Your mockups are full of placeholder text.',
    prompt: 'I am designing a [component] showing [what]. Fields: [fields].\n\nGenerate 15 realistic entries as a table. Include edge cases: very long and very short values, a missing optional field, non-English names, and one surprise. Mark the edge cases.',
    check: 'Do not use real people\'s details. Make sure invented names and addresses are plainly fictional.'
  },
  {
    id: 'r-component-doc', stage: 'Handoff', title: 'Document a component',
    when: 'A component exists and its documentation does not.',
    prompt: 'Here is what I know about our [component]: [variants, states, where it is used, known rules].\n\nDraft documentation with: purpose, when to use and when not to, variants, states, content guidelines and accessibility notes. Put a question mark next to anything you had to assume.',
    check: 'Resolve every question mark with the people who built it.'
  },
  {
    id: 'r-week', stage: 'Life', title: 'Plan the week from a brain dump',
    when: 'Monday, or whenever your head is full.',
    prompt: 'Everything on my mind, unsorted:\n\n[brain dump]\n\nFixed commitments: [list]\nBest focus hours: [when]\n\nSort into must, good, can wait, drop. Propose a realistic day-by-day plan and say what you would cut if it does not fit.',
    check: 'You decide what gets dropped.'
  },
  {
    id: 'r-explain', stage: 'Life', title: 'Explain it to me three ways',
    when: 'You need to understand something outside your field quickly.',
    prompt: 'Explain [topic] three ways: in two sentences, with an analogy from design, and in a short paragraph with the correct terms. Then ask me two questions to check I understood.',
    check: 'For anything you will act on, confirm the key facts elsewhere.'
  },
  {
    id: 'r-decision', stage: 'Life', title: 'Stress-test a decision',
    when: 'You are leaning one way and want to see the other side.',
    prompt: 'I am leaning toward [decision] because [reasons].\n\nMake the strongest honest case against it. Then imagine it went badly a year from now and give the three most likely reasons. End with the questions I should answer first. Do not choose for me.',
    check: 'For money, health or legal decisions, talk to a qualified person as well.'
  }
];
