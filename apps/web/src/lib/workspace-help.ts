// Local product guidance only. No model request, workspace lookup, or data access.
type Guidance = { text: string; link?: [string, string] };
type Topic = { match: RegExp; text: string; link: [string, string] };

const topics: Topic[] = [
  {
    match:
      /\b(video call|screen shar(?:e|ing)|group video|translated captions?)\b|वीडियो कॉल/i,
    text: "Study rooms support shared cards, Table talk messages and direct two-person audio where supported. Group video, screen sharing and translated captions are not available in Study rooms.",
    link: ["Open study rooms", "/rooms"],
  },
  {
    match:
      /\b(?:print|save as pdf|export (?:notes|answer|pdf)|download (?:answer|revision sheet)|handwrit(?:ing|ten)[ -]style|generate handwritten|convert (?:text|answer).*handwrit|handwritten notes (?:generate|output|print))\b|प्रिंट|हैंडरिटन.*(?:बना|जनरेट)/i,
    text: "In Exam prep, open Last-day exam prep and generate an answer or revision sheet. Enable handwritten style and select Print notes; your browser can print or Save as PDF. This renders a local handwriting font, not a whole AI-generated handwritten document.",
    link: ["Open revision and print tools", "/exam#last-day"],
  },
  {
    match:
      /\b(?:eruku|handwriting preview|handwritten (?:png|line|image)|handwriting (?:image|generator))\b/i,
    text: "In the exam handwriting preview, you can render a handwriting-style PNG locally. Optional Eruku is a configured, single-line model trial with explicit consent; full answers use local handwritten-style printing.",
    link: ["Open handwriting tools", "/exam#last-day"],
  },
  {
    match:
      /\b(?:ocr|scan(?:ned|ning)?|handwriting recognition|extract (?:text|handwriting)|recogniz(?:e|ing) handwriting|handwritten (?:notes|pdf|photo|pages?))\b|हस्तलिखित|स्कैन|हैंडरिटन/i,
    text: "Open Last-day exam prep, select your private subject and expand Scan handwritten notes / diagrams. Choose the file or pages, grant OCR-provider consent if you want recognition, then review and correct the extracted draft before saving. Scanned pages may need OCR even when the PDF uploads successfully.",
    link: ["Open notes and exam tools", "/exam"],
  },
  {
    match:
      /\b(?:pdfs?|uploads?|import|documents?|attach(?:ment)?|class notes|theory notes)\b|पीडीएफ|अपलोड|नोट्स/i,
    text: "Open Last-day exam prep, choose a private subject and source type (Theory notes, Previous-year paper or Faculty important questions). Upload a selectable-text PDF and review the extracted pages. For image-only pages use Scan handwritten notes / diagrams instead.",
    link: ["Open PDF import", "/exam#last-day"],
  },
  {
    match:
      /\b(?:bfs|breadth.first|dfs|depth.first|ucs|uniform.cost|a.star|search trace|pathfinding)\b|\ba\*(?=\W|$)|बीएफएस|डीएफएस/i,
    text: "Open AI laboratory, choose the search experiment, then select BFS, DFS, UCS or A*. Set up the graph/start and goal, run the experiment and use the replay controls to inspect the frontier and result. For a theory explanation, use Ask & learn.",
    link: ["Open search laboratory", "/lab"],
  },
  {
    match:
      /\b(?:feedback|rate (?:an?|the) answer|rating|not bad|clarity rating)\b|फीडबैक|रेटिंग/i,
    text: "Open Study assistant and send a question. The feedback control beneath the assistant answer lets you choose a rating and clear it. This rates the response, not your grade.",
    link: ["Open Study assistant", "/assistant"],
  },
  {
    match:
      /\b(?:rooms?|collaborat\w*|group study|invite|ticket|study partner|study table|table talk|room audio)\b|स्टडी रूम|दोस्त|कमरा/i,
    text: "Open Study rooms. Start a study table, enter a title and create an invitation ticket, or join with the ticket you received. Members can use shared cards and Table talk. Direct two-person audio depends on browser/network support.",
    link: ["Open study rooms", "/rooms"],
  },
  {
    match:
      /\b(?:pyqs?|past papers?|previous.year|important questions?|predict|rank(?:ing)?|last.day|exam.ready|exam answer|revision sheet)\b|पिछले साल|इंपोर्टेंट सवाल|प्रश्न पत्र/i,
    text: "Open Last-day exam prep. Select the subject and add previous-year papers, faculty-important questions and theory notes. Rank priorities, then generate supported answers using matching theory evidence. Priorities aren't guaranteed exam predictions; a question paper alone is not verified answer evidence.",
    link: ["Open last-day exam prep", "/exam#last-day"],
  },
  {
    match:
      /\b(?:profile|avatar|photo|display name|account details|student id|usn)\b|प्रोफाइल|नाम|फोटो/i,
    text: "Open Settings to view your own account and editable study preferences. Click your profile picture to change or remove the profile photo. I cannot expose another student's account details or database records.",
    link: ["Open profile settings", "/settings"],
  },
  {
    match:
      /\b(?:password|reset|recovery|forgot|sign out|logout|log out|security)\b|पासवर्ड|लॉगआउट/i,
    text: "Use Settings for account/security options and Sign out. If you forget your password, use Reset password on the sign-in form, following the recovery instructions there. Never enter a password or recovery code in Lowkey.",
    link: ["Open account settings", "/settings"],
  },
  {
    match:
      /\b(?:settings|preferences|language|theme|dark mode|light mode|snow(?:fall| background)?)\b|भाषा|थीम|सेटिंग/i,
    text: "Open Settings for learning preferences, language and study goals. Use the moon/sun control in the workspace header to change appearance; the Snow toggle controls the signed-in workspace snowfall separately.",
    link: ["Open settings", "/settings"],
  },
  {
    match:
      /\b(?:quiz|mock exam|practice test|exam prep|revise|revision|exam|practice|test)\b|परीक्षा|एग्जाम/i,
    text: "Open Exam prep for revision planning and practice quizzes. Attempt questions, check your results and revisit weaker topics. Last-day exam prep is the separate workflow for private documents and evidence-based exam answers.",
    link: ["Open exam prep", "/exam"],
  },
  {
    match:
      /\b(?:voice|audio|microphone|dictation|speak|listen|speech|live studio|vision)\b|आवाज|आवाज़|माइक/i,
    text: "Open Live studio for browser dictation and document/visual review. Allow microphone access and review the transcript before transferring it. Realtime voice and vision features require configured providers; use text if unavailable.",
    link: ["Open live studio", "/live"],
  },
  {
    match:
      /\b(?:lab|laboratory|algorithm|visuali[sz]ation|replay|graph trace|experiment|unification|chaining)\b|एल्गोरिदम|लैब/i,
    text: "Open AI laboratory, select an experiment, set its inputs and run it. Use the replay controls to step through actual experiment output rather than a static illustration.",
    link: ["Open AI laboratory", "/lab"],
  },
  {
    match:
      /\b(?:knowledge map|mind map|prerequisites|topic relationships|graph map)\b|नॉलेज मैप/i,
    text: "Open Knowledge map. Select a course topic and follow prerequisite links to see which related lesson to revisit first.",
    link: ["Open knowledge map", "/knowledge"],
  },
  {
    match:
      /\b(?:assistant|chatbot|tutor|citations?|sources?|ask (?:and|&)? ?learn|ask cortex)\b|चैटबॉट|असिस्टेंट/i,
    text: "Open Study assistant or switch Lowkey to Ask & learn. For course questions, choose the relevant subject and review source references; private-subject search uses your local workspace evidence. General questions use a separate answer route when available.",
    link: ["Open Study assistant", "/assistant"],
  },
  {
    match:
      /\b(?:evaluation|performance checks?|latency|response time|routing)\b/i,
    text: "Open Evaluation to inspect routing, response timings and tool behavior. This reports system behavior, not university grades.",
    link: ["Open evaluation", "/evaluation"],
  },
  {
    match:
      /\b(?:lesson|lessons|learn|course list|subjects?|bookmark|saved cards)\b|पाठ|लेसन|सब्जेक्ट/i,
    text: "Open Lessons, select an enrolled subject and topic, then read its explanation and recall question. You can mark completion, bookmark a recall card or queue a difficult topic for revision.",
    link: ["Open lessons", "/learn"],
  },
  {
    match:
      /\b(?:workspace|desk|dashboard|progress|study target|home)\b|वर्कस्पेस|डैशबोर्ड/i,
    text: "Your workspace desk combines your enrolled coursework, progress and daily study target. Start a topic from Lessons or revisit your revision queue in Exam prep.",
    link: ["Open workspace", "/workspace"],
  },
];

export function privateWorkspaceRequest(
  question: string,
): Guidance | undefined {
  const q = question.normalize("NFKC").toLowerCase().trim();
  if (
    /\b(?:other (?:users?|students?|accounts?)|another (?:user|student|person|account)|(?:all|everyone.s) (?:users?|emails?|accounts?|profiles?)|database records|private records|api keys?)\b|दूसरे.*(?:अकाउंट|डेटा|ईमेल)/i.test(
      q,
    )
  ) {
    return {
      text: "Workspace help cannot look up private records, credentials or other people's data. You can manage your own settings and use shared study rooms only with invited members.",
    };
  }
  return undefined;
}

export function workspaceHelp(question: string): Guidance | undefined {
  const q = question.normalize("NFKC").toLowerCase().trim();
  const privacy = privateWorkspaceRequest(q);
  if (privacy) return privacy;
  const product =
    /\b(?:cortex|workspace|website|site|feature|tool|button|tab|page|menu|navigation|where|open|find|go to|click|use|upload|scan|print|download|join|create|change|enable|disable|kaha[nm]?|kidhar|kaise|kis jagah|konsa|kholo|karu|kare)\b|कहा[ँं]?|किधर|कैसे|खोल|कौन|किस जगह|बटन|वेबसाइट/i.test(
      q,
    );
  const academic =
    /^(?:explain|compare|solve|define|derive|prove|summari[sz]e|calculate|teach me|answer|what is)\b|\b(?:difference between|meaning of|definition of)\b|(?:क्या है|समझाओ|समझा दो)/i.test(
      q,
    );
  const explicitProduct =
    /\b(?:cortex|workspace|website|site|feature|tool|button|tab|page|menu|where|open|find|go to|click|kaha[nm]?|kidhar|kis jagah)\b|कहा[ँं]?|किधर|खोल|वेबसाइट|बटन/i.test(
      q,
    );
  if (academic && !explicitProduct) return undefined;
  if (
    /^(?:what is cortex|what can (?:cortex|this website) do|what features|which features|list (?:the )?features|show (?:me )?(?:the )?features|cortex features|website features)\b/i.test(
      q,
    )
  )
    return {
      text: "CORTEX has Lessons, Knowledge map, AI laboratory, Exam prep with PDF/OCR and handwritten-style printing, Study rooms, Study assistant, Live studio, Evaluation and Settings. Ask me where to find any of these; use Ask & learn for academic questions.",
      link: ["Open workspace", "/workspace"],
    };
  const topic = topics.find((entry) => entry.match.test(q));
  if (
    topic &&
    (product ||
      /^(?:how (?:do|can|to|does|will)|can (?:i|it|you)|does|is there|do you|what about)\b/.test(
        q,
      ) ||
      q.split(/\s+/).length <= 3)
  )
    return { text: topic.text, link: topic.link };
  if (
    /\b(?:what|which|show|list|tell me|kya)\b.*\b(?:features|tools|cortex|workspace|website)\b|(?:क्या|कौन).*(?:फीचर|वर्कस्पेस)/i.test(
      q,
    )
  )
    return {
      text: "CORTEX has Lessons, Knowledge map, AI laboratory, Exam prep with PDF/OCR and handwritten-style printing, Study rooms, Study assistant, Live studio, Evaluation and Settings. Ask me where to find any of these; use Ask & learn for academic questions.",
      link: ["Open workspace", "/workspace"],
    };
  if (
    product &&
    /\b(?:feature|cortex|workspace|website|site|button|tab|page|menu|navigation)\b/.test(
      q,
    )
  )
    return {
      text: "I haven't identified that CORTEX feature confidently. Tell me its exact name or the page you're on, and I can point you to the available controls. I won't invent a feature or claim access to your data.",
    };
  return undefined;
}
