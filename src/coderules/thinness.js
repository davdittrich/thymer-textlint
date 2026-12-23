// @ts-check
// The word lists of semantic-thinness in slopless 0.2.42. The rule in slopless.js has their matcher. This file has no code, because the lists are longer than all other rules of that file.

/**
 * mode: "full" fits the whole sentence, "contains" any part, and "suffix" its end. A template can start with its own one, also with "prefix" (the start) or "connector" (the start, before "and", "but", "so" or "yet").
 * most: the most words in the sentence. broad: a concrete word excuses it. linked: also in a sentence with "because" and the like.
 * templates: with "|" between them. A name in braces stands for one entry of this slot.
 * @typedef {{ mode: string, most: number, broad?: true, linked?: true, templates: string, slots: Record<string, string> }} Thin
 */

/** @type {Record<string, Thin>} */
export const THIN = {
  'abstract-agency-personification': {
    mode: 'contains', most: 34, broad: true, linked: true,
    templates: `{abstractAgent} seemed to {cognitionVerb} that {emptyShift}|{abstractAgent} was {speechVerb} that {emptyInstitutionalClaim}|{abstractAgent} was asking for {softAnswer}|
{abstractAgent} knew it needed to {identityChange}|{abstractAgent} wanted to become {selfEvaluation}|{abstractAgent} had been waiting for {abstractPayoff} to {becomingVerb}|
{abstractContainer} held {humanGroup} until {abstractPayoff} arrived|{abstractMeaning} lives in what it {availabilityVerb}|{abstractSilence} in {technicalSurface} said {emptyComparison}|
{roadmapSubject} stopped being a plan and started becoming {abstractStructure}|{pathSubject} is obvious once {abstractObstacle} is no longer allowed to lead|
{opportunitySubject} is to let {abstractWork} teach us what {abstractWork} is|{answerSubject} was always closer than {abstractSearch} made it seem|{abstractAgent} asks for {identityRequest}|
something opens when {softCondition}`,
    slots: {
      abstractAgent: 'the brand|the conversation|the dashboard|the data|the decision|the energy|the market|the moment|the next level|the product|the room|the roadmap|the strategy|the system|the work',
      cognitionVerb: 'know|realize|remember|understand',
      emptyShift: 'something important was beginning to shift|something needed to change|the next chapter was ready|the work was becoming clearer',
      speechVerb: 'asking|saying|whispering',
      emptyInstitutionalClaim: 'the organization had outgrown its old questions|the work was ready for a different answer|the system was ready to become more human',
      softAnswer: 'a more human answer|a more honest answer|a more intentional answer',
      identityChange: 'stop performing and start belonging|stop optimizing and start listening|stop scaling and start meaning something',
      selfEvaluation: 'more honest with itself|more human|more intentional|what it was meant to be',
      abstractPayoff: 'alignment|clarity|courage|meaning|possibility|purpose',
      becomingVerb: 'arrive|become what it was always becoming|show up|take shape',
      abstractContainer: 'the conversation|the moment|the room|the work',
      humanGroup: 'everyone|the group|the team|them|us',
      abstractMeaning: 'the meaning of the decision|the truth of the moment|the value of the work',
      availabilityVerb: 'makes available|opens|reveals',
      abstractSilence: 'the silence|the quiet',
      technicalSurface: 'the dashboard|the report|the room',
      emptyComparison: 'more than the metrics could say|more than the numbers could explain|what the strategy could not admit',
      roadmapSubject: 'the roadmap|the plan|the strategy',
      abstractStructure: 'a permission structure|a listening structure|a possibility structure',
      pathSubject: 'the path forward|the way through',
      abstractObstacle: 'the noise|the old story|the old question',
      opportunitySubject: 'the real opportunity|the next opportunity',
      abstractWork: 'the work|the process|the system',
      answerSubject: 'the answer|the solution|the truth',
      abstractSearch: 'the search|the question|the work',
      identityRequest: 'a version of you that can hold more truth|a version of us that can hold more complexity|a version of the team that can hold more ambiguity',
      softCondition: 'you stop forcing the answer and start honoring the question|the old story stops leading the room|the work stops trying to prove itself',
    },
  },
  'abstract-contrast': {
    mode: 'full', most: 12,
    templates: `{abstractSubject} is not {abstractObject} it is {abstractObject}|{abstractSubject} is not about {abstractObject} it is about {abstractObject}|
{abstractSubject} {metaphorVerb} in {abstractObject} not in {abstractObject}|this is not {abstractObject} this is {abstractObject}|the point is not {abstractObject} the point is {abstractObject}`,
    slots: {
      abstractSubject: 'prevention|healing|growth|trust|leadership|connection|confidence|discipline|change|repair|the work|the lesson|the answer|the process|the practice|the point|the problem',
      abstractObject: `control|clarity|repair|practice|consistency|rehearsal|the lecture|the lesson|the work|the process|the outcome|the mindset|the rhythm|the pattern|the storm|the quiet|the answer|the point|the performance`,
      metaphorVerb: 'lives|lands|starts|sits|rests|belongs|shows up',
    },
  },
  'abstract-metaphor-claim': {
    mode: 'contains', most: 42, broad: true,
    templates: `{abstractSubject} {metaphorVerb} in {abstractObject}|{abstractSubject} {metaphorVerb} mostly in {abstractObject}|{abstractSubject} {metaphorVerb} inside {abstractObject}|
{abstractSubject} {metaphorVerb} after {abstractObject}|{abstractSubject} {metaphorVerb} with {abstractObject}|{abstractSubject} {linkingVerb} {abstractComplement}|
{artifactSubject} {metaphorVerb} its {answerNoun} to {abstractDestination}|{artifactSubject} {linkingVerb} wearing a {surfaceNoun} over an {emptyNoun}|
{artifactSubject} {metaphorVerb} like a {humanRole} after a {vagueEvent}|{abstractSubject} {linkingVerb} {infrastructureNoun} with {abstractObject}|{abstractSubject} behaves like a {filterNoun}|
{artifactSubject} adds another {layerNoun} to {diagnosisObject}|{artifactSubject} add another {layerNoun} to {diagnosisObject}|full: {identityArtifact} {linkingVerb} the {artifactRole}|
full: the {identityArtifact} {linkingVerb} the {artifactRole}|full: {identityArtifact} {linkingVerb} the {artifactRole} now|full: the {identityArtifact} {linkingVerb} the {artifactRole} now|
full: {audiencePreposition} the {automatedAudience} the {identityArtifact} {linkingVerb} the {artifactRole}|
full: {audiencePreposition} the {automatedAudience} {identityArtifact} {linkingVerb} the {artifactRole}|
full: {audiencePreposition} the {automatedAudience} {audienceActivity} the {identityArtifact} {linkingVerb} the {artifactRole}|
full: {audiencePreposition} the {automatedAudience} {audienceActivity} {identityArtifact} {linkingVerb} the {artifactRole}`,
    slots: {
      abstractSubject: `ai visibility|ai assistants|average rank|crawler access|prevention|problem solving|trust|clarity|repair|growth|change|resilience|confidence|connection|discipline|leadership|healing|progress|safety|
accountability|momentum|consistency|daily life|the answer|the brand|the page|the work|the lesson|the process|the practice|the relationship`,
      metaphorVerb: "lives|lands|sits|starts|belongs|rests|moves|breathes|travels|vanishes|disappears|outsources|cannot outsource|can't outsource|arrives|settles|grows|shows up|takes root|holds",
      artifactSubject: 'ai overviews|content|structured data|the answer|the brand|the business|the page|the post|the report|visibility',
      identityArtifact: 'feed|page|prompt|dashboard|database|index|schema|metadata|report|spreadsheet|interface|pipeline|model|content',
      artifactRole: 'product|strategy|decision|answer|business|brand|storefront|market|distribution|experience|work|source of truth',
      audiencePreposition: 'for|to',
      automatedAudience: 'agent|ai assistant|algorithm|assistant|crawler|machine|model|ranking system|recommendation engine|search agent',
      audienceActivity: 'choosing the product|doing the shopping|making the decision|ranking the results|reading the page',
      abstractObject: `consequences|diagnosis|rehearsal|repair|practice|consistency|attention|patience|discipline|the work|the process|the lesson|the moment|the pattern|the relationship|the conversation|the storm|the quiet|
the rhythm|metadata`,
      linkingVerb: 'is|was|becomes|became|remains',
      abstractComplement: 'a steadier rhythm|a quieter practice|a different kind of repair|a form of rehearsal|a kind of discipline|a daily practice|the real curriculum|the actual work',
      answerNoun: 'answer|explanation|job|meaning|proof|substance',
      abstractDestination: 'metadata|schema|the plugin panel|the spreadsheet|the dashboard|the tool',
      surfaceNoun: 'clean jacket|fancy jacket|nice jacket|sharp jacket|polished jacket',
      emptyNoun: 'empty shirt|empty body|empty page|empty shell|hollow shell',
      humanRole: 'contractor|consultant|vendor|agency|freelancer',
      vagueEvent: 'vague scope call|vague kickoff|bad kickoff|loose briefing|messy handoff',
      infrastructureNoun: 'plumbing|machinery|scaffolding',
      filterNoun: 'trust filter|qualification filter|credibility filter|source filter',
      layerNoun: 'layer|dimension|surface',
      diagnosisObject: 'the diagnosis|the report|the audit|the decision|the analysis',
    },
  },
  'abstract-personification-line': {
    mode: 'contains', most: 24, broad: true,
    templates: `{abstractSubject} had no place in {thinContainer}|{abstractSubject} entered {socialPlace}|{abstractSubject} moved through {socialPlace}|{abstractSubject} took over {socialPlace}`,
    slots: {
      abstractSubject: 'fear|sadness|doubt|panic|regret|shame|certainty|hope|pressure',
      thinContainer: 'her schedule|his schedule|their schedule|the plan|the room',
      socialPlace: 'the room|the conversation|the meeting|the call|the review|the table',
    },
  },
  'body-emotion-shorthand': {
    mode: 'contains', most: 80, broad: true,
    templates: `{bodySubject} {feltVerb} {bodySensation}|{bodySubject} {bodyReactionVerb}|{bodySubject} {bodyReactionVerb} {bodyReactionModifier}|{bodySubject} {feltVerb} like {weightImage}|
{objectSubject} {feltVerb} like {weightImage}|{breathSubject} caught in {throatTarget}`,
    slots: {
      bodySubject: `her chest|his chest|my chest|their chest|cassia's chest|her stomach|his stomach|cassia's stomach|cassia's throat|her shoulders|his shoulders|her throat|his throat|her ribs|his ribs|her paws|his paws|
my paws|her heart|his heart|my heart`,
      feltVerb: 'felt|went',
      bodyReactionVerb: 'tightened|dropped|sank|closed|clenched|knotted|went tight',
      bodyReactionModifier: 'hard|again|at once|all at once',
      bodySensation: 'a sudden heavy thump|a heavy thump|heavy|cold|tight|small|hollow|strange',
      weightImage: 'a weight|a stone|a rock|lead|ice',
      objectSubject: 'the badge on her chest|the badge on his chest|the silver badge on her chest|the silver badge on his chest|the medal on her chest|the medal on his chest',
      breathSubject: "her breath|his breath|my breath|cassia's breath",
      throatTarget: 'her throat|his throat|my throat|their throat',
    },
  },
  'body-knows': {
    mode: 'contains', most: 80, linked: true,
    templates: `{wisdomSubject} {wisdomVerb}|{wisdomSubject} {wisdomVerb} {genericObject}|{wisdomSubject} {wisdomVerb} what {genericSubject} {thinPredicate}|
{wisdomSubject} {wisdomVerb} long before {mindSubject} {mindVerb}|{wisdomSubject} becomes the map when {mindSubject} is still {abstractMotion}|
{cellsSubject} recognize the difference between {abstractState} and {abstractState}`,
    slots: {
      wisdomSubject: 'the body|your body|her body|his body|their body|the mind|your nervous system|the nervous system|the breath|your breath',
      wisdomVerb: 'knows|knew|remembers|remembered|learns|learned|notices|noticed|softens|settles',
      genericObject: 'the pattern|the truth|the difference|what matters|what it knows|what happens often',
      genericSubject: 'it|we|you|the mind|the heart',
      thinPredicate: 'needs|wants|knows|has been carrying|is ready to release',
      mindSubject: 'the mind|your mind|her mind|his mind',
      mindVerb: 'admits it|understands|catches up|can explain it',
      abstractMotion: 'arguing with the road|arguing with the truth|chasing the old answer',
      cellsSubject: 'your cells|the cells',
      abstractState: 'achievement|alignment|certainty|permission|progress',
    },
  },
  'deictic-summary': {
    mode: 'contains', most: 80, broad: true,
    templates: `full: {deicticCopula} the {summaryNoun}|full: {deicticCopula} the {evaluativeAdjective} {summaryNoun}|full: {deicticSubject} {linkingVerb} the {summaryNoun}|
connector: {deicticSubject} {linkingVerb} the {summaryNoun}|full: {deicticSubject} {linkingVerb} the {evaluativeAdjective} {summaryNoun}|
{deicticSubject} {linkingVerb} the {summaryNoun} that {thinPredicate}|{deicticSubject} {linkingVerb} the {summaryNoun} {genericAudience} {reactionVerb}|{deicticSubject} {summaryVerb} the {summaryNoun}|
{deicticSubject} {summaryVerb} the {evaluativeAdjective} {summaryNoun}|{deicticSubject} {meaningVerb} {summaryNoun}|{deicticSubject} {explanationVerb} {summaryNoun}|
{deicticSubject} {explanationVerb} the {summaryNoun}|{deicticSubject} {speechVerb} {deicticSubject} {linkingVerb} the {summaryNoun}|
{deicticSubject} {meaningVerb} {abstractSubject} {linkingVerb} {weakJudgment}|{deicticSubject} {explanationVerb} why {abstractSubject} {abstractVerb}|
{deicticSubject} {explanationVerb} how {abstractSubject} {abstractVerb}|{deicticSubject} means the {artifactNoun} has to {thinObligation}|
{deicticSubject} means the {artifactNoun} has to contain {abstractObject} worth {abstractGerund}|{deicticSubject} {linkingVerb} the kind of {summaryNoun}|
{deicticSubject} {linkingVerb} the type of {summaryNoun}|{deicticSubject} fits the {abstractSituation}|{deicticSubject} {changeVerb} the {changeObject}|
{deicticSubject} {linkingVerb} where {abstractSubject} {abstractVerb}|{deicticSubject} {linkingVerb} how {abstractSubject} {abstractVerb}|
{deicticSubject} {linkingVerb} why {abstractSubject} {importanceVerb}|{deicticSubject} {linkingVerb} where {abstractSubject} {startVerb}|
{deicticSubject} {linkingVerb} the reason {abstractSubject} {importanceVerb}`,
    slots: {
      deicticCopula: "that is|this is|it is|that's|this's|it's",
      deicticSubject: 'that|this|it',
      linkingVerb: 'is|was',
      evaluativeAdjective: 'real|strange|deeper|hard|quiet|simple|honest|actual|central|boring|useful|missing|whole|right|wrong|entire',
      summaryNoun: `part|piece|promise|truth|lesson|point|reward|nature|invitation|shift|work|report|decision|decisions|fix|problem|question|audit question|strategy|plan|surface|layer|source material|issue|signal|reason|
takeaway|ask|bet|deal|job|test|story|requirement|request`,
      summaryVerb: 'changes|changed|shifts|shifted',
      changeVerb: 'changes|changed|reshapes|reframes',
      changeObject: 'brief|page brief|report|plan|strategy|conversation|decision',
      abstractSituation: 'world|world we are in|moment|reality|new reality|search reality|context',
      meaningVerb: "means|meant|does not mean|doesn't mean",
      explanationVerb: 'shows|showed|explains|explained|proves',
      speechVerb: 'says|said|tells|told',
      weakJudgment: 'useless|useful|simple|enough|wrong|right|dead|alive',
      artifactNoun: 'article|content|draft|page|post|report|source',
      thinObligation: 'be useful|stand alone|carry the answer|contain the signal|contain the useful part',
      abstractObject: 'source material|evidence|detail|context|substance|signal',
      abstractGerund: 'retrieving|citing|sharing|remembering',
      genericAudience: 'nobody|people|fans|everyone|most people|teams|leaders',
      reactionVerb: 'wants to hear|love|loves|miss|misses|forget|forgets|avoid|avoids',
      thinPredicate: 'matters|changes everything|makes the difference|survives|does the work',
      abstractSubject: `progress|trust|clarity|content|engagement|source material|the work|the shift|the lesson|the story|the answer|the focus|the strategy|the plan|the problem|the solution|the report|the decision|everything`,
      abstractVerb: 'lives|starts|begins|happens|changes|settles|works|matters|moves',
      importanceVerb: 'matters|works|changes|counts|sticks',
      startVerb: 'starts|begins|begins to feel different|happens|shows up|takes root',
    },
  },
  'different-job-summary': {
    mode: 'full', most: 8,
    templates: `{deicticSubject} {linkingVerb} a different {genericWorkNoun}`,
    slots: {
      deicticSubject: 'that|this|it',
      linkingVerb: 'is|was',
      genericWorkNoun: 'job|problem|question|conversation',
    },
  },
  'emotion-as-substance': {
    mode: 'contains', most: 14,
    templates: `the {abstractEmotion} finally {substanceMotion} out of {bodyContainer}|the {abstractEmotion} {substanceMotion} out of {bodyContainer}|{abstractEmotion} {substanceMotion} out of {bodyContainer}|
{abstractEmotion} {substanceMotion} over {personTarget}|{abstractEmotion} {substanceMotion} over {placeTarget}|{abstractEmotion} {substanceMotion} in {bodyContainer}|
{abstractEmotion} {substanceMotion} through {placeTarget}|{abstractEmotion} pooled at the edges of {abstractContainer}|{abstractEmotion} entered {placeTarget} like a {substanceImage}|
{abstractEmotion} tightened in {bodyContainer}`,
    slots: {
      abstractEmotion: 'anger|dread|fear|guilt|panic|regret|relief|shame|tension|certainty|clarity|confusion|hope',
      substanceMotion: 'built|coiled|drained|flooded|left|melted|rolled|rose|sat|settled|rested|hung|washed|tightened|spread|moved',
      bodyContainer: 'her chest|his chest|their chest|her posture|his posture|their posture|her voice|his voice|their voice|her eyes|his eyes|their eyes',
      personTarget: 'cassia|arden|liska|her|him|them|the girl|the group',
      placeTarget: 'the conversation|the room|the yard|the courtyard|the alley|the group|the table|the team',
      abstractContainer: 'the choice|the conversation|the decision|the moment',
      substanceImage: 'temperature change|weather change|weight in the room',
    },
  },
  'empty-atmosphere-shift': {
    mode: 'full', most: 12,
    templates: `{placeSubject} {feltVerb} {atmosphereState}|{placeSubject} {feltVerb} {weakAdverb} {atmosphereState}|{placeSubject} {feltVerb} {atmosphereState} {weakModifier}|
{atmosphereSubject} {feltVerb} {atmosphereState}|{atmosphereSubject} {feltVerb} {atmosphereState} {weakModifier}|{atmosphereSubject} {feltVerb} {weakAdverb} {atmosphereState}`,
    slots: {
      placeSubject: 'the yard|the room|the house|the street|the compound|the kitchen|the workshop|the courtyard|the market',
      atmosphereSubject: 'the air|the quiet|the silence|the moment|the mood|the rooms|everything',
      feltVerb: 'felt|went|became|turned|seemed',
      weakAdverb: 'suddenly|just|so|somehow',
      atmosphereState: 'cold|quiet|still|empty|different|heavy|strange|wrong',
      weakModifier: 'now|again|after that|for a moment',
    },
  },
  'empty-emotional-weather': {
    mode: 'full', most: 12,
    templates: `{atmosphereSubject} {weatherVerb} {placePhrase}|{atmosphereSubject} {weatherVerb} between {humanGroup}|{atmosphereSubject} {weatherVerb} in {placeNoun}|
{atmosphereSubject} {weatherVerb} over {placeNoun}`,
    slots: {
      atmosphereSubject: 'silence|a silence|quiet|a quiet|tension|a tension|stillness|a stillness|pressure|a pressure|weight|a weight|unease|an unease|distance|a distance|calm|a calm|heaviness|a heaviness',
      weatherVerb: 'sat|hung|settled|filled|moved|spread|stretched|landed|fell|returned|remained',
      placePhrase: 'in the room|over the room|between them|around them|in the air|over the table|across the room|inside the house|through the hallway',
      placeNoun: 'the room|the house|the hallway|the kitchen|the office|the meeting room|the air|the table|the space|the doorway',
      humanGroup: 'them|the two of them|the group|the family|the team|the couple|the room',
    },
  },
  'empty-quantification': {
    mode: 'suffix', most: 24,
    templates: `{minimizer} put a number on {deicticObject}`,
    slots: {
      minimizer: 'just|simply|merely|basically',
      deicticObject: 'it|this|that',
    },
  },
  'empty-scene-state': {
    mode: 'contains', most: 80, broad: true,
    templates: `{placeSubject} {linkingVerb} {thinState}|{placeSubject} {linkingVerb} {thinState} {weakModifier}|{placeSubject} {linkingVerb} {weakBeforeState} {thinState}|{placeSubject} went {thinState}|
{groupSubject} went {thinState}|{sceneElement} {linkingVerb} {thinState}|{sceneElement} {linkingVerb} {thinState} {weakModifier}|{sceneElement} {linkingVerb} {weakBeforeState} {thinState}|
{sceneElement} filled {placeObject}`,
    slots: {
      placeSubject: `the room|the yard|the house|the hallway|the kitchen|the office|the classroom|the street|the porch|the table|the stairwell|the lobby|the corridor|the bedroom|the car|the bus stop|the platform|
the meeting room|the waiting room|the doorway|the apartment|the studio|the rooms|everything`,
      sceneElement: 'the air|the silence|silence|the space|the light|the morning|the afternoon|the evening|the moment|the room|the scene|the atmosphere|the quiet',
      groupSubject: 'everyone|the cubs|the children|the group|the team',
      placeObject: 'the yard|the room|the courtyard|the hallway|the street',
      linkingVerb: 'was|were|felt|seemed|looked|remained|stayed|became|turned',
      thinState: 'empty|quiet|still|silent|heavy|cold|dark|dim|hushed|bare|blank|calm|tense|strange|different|unchanged|small|distant',
      weakBeforeState: 'just|suddenly|so',
      weakModifier: 'again|now|somehow|for once|after that',
    },
  },
  'empty-scene-transition': {
    mode: 'full', most: 12, broad: true,
    templates: `{genericSubject} {changeVerb}|{genericSubject} {changeVerb} {weakModifier}|{genericSubject} {changeVerb} {genericObject}|{weakModifier} {genericSubject} {changeVerb}|{genericSubject} {passageVerb}`,
    slots: {
      genericSubject: `it|everything|something|things|the moment|the scene|the room|the day|the night|the conversation|the energy|the mood|the air|the silence|the feeling|the dynamic|the situation|the story|the work`,
      changeVerb: 'changed|shifted|moved|turned|tilted|settled|opened|broke|landed|clicked|happened',
      passageVerb: 'passed|faded|ended|began|started|continued|returned',
      weakModifier: 'after that|from there|again|then|somehow|a little|in that moment',
      genericObject: 'everything|the scene|the room|the conversation|the day|the moment|the work',
    },
  },
  'empty-significance-occasion': {
    mode: 'contains', most: 30, linked: true,
    templates: `prefix: {deicticSubject} {significanceVerb} {occasion}|prefix: {witness} {deicticSubject} {abstractNoun} {shapeVerb}|prefix: {witness} {abstractNoun} {shapeVerb}|
prefix: {witness} how {deicticSubject} {abstractNoun} {shapeVerb}|prefix: {witness} how {abstractNoun} {shapeVerb}`,
    slots: {
      deicticSubject: `that|this|it|the difference|the distinction|the detail|the gap|the timing|the framing|the wording|the order|the choice|that difference|this difference|that distinction|this distinction|that detail|
this detail|that choice|this choice|that gap|this gap|one|a single`,
      significanceVerb: 'matters|mattered|counts|counted|sticks|stuck',
      occasion: 'when|whenever|for|once',
      witness: "i've seen|i have seen|we've seen|we have seen|i've watched|i have watched|we've watched|we have watched|i've noticed|we've noticed|i've felt|we've felt",
      abstractNoun: `difference|distinction|detail|gap|timing|framing|wording|order|choice|decision|shift|habit|mindset|attitude|pattern|approach|clarity|focus|discipline|consistency|alignment|momentum|trust|culture|tone`,
      shapeVerb: `shape|shapes|shaped|change|changes|changed|drive|drives|drove|decide|decides|decided|define|defines|defined|turn|turns|turned|make|makes|made|determine|determines|determined|transform|transforms|
transformed|set|sets|move|moves|moved|play out|play|plays|played|affect|affects|affected|influence|influences|influenced`,
    },
  },
  'fixed-metaphor-frame': {
    mode: 'full', most: 12,
    templates: `{placeSubject} was a {metaphorNoun} of {imageNoun} and {imageNoun}`,
    slots: {
      placeSubject: 'the south pier|the pier|the catwalk|the courtyard',
      metaphorNoun: 'graveyard|tightrope|maze',
      imageNoun: 'shadows|salt spray|dust|ash|vipers|smoke',
    },
  },
  'gaze-choreography': {
    mode: 'contains', most: 80, broad: true,
    templates: `{gazeSubject} {gazeVerb} {gazeTarget}|{gazeSubject} {movementVerb} from {gazeTarget} to {gazeTarget}|{humanSubject} followed {possessive} gaze to {gazeTarget}|
{humanSubject} traced {objectSubject} with {possessive} eyes`,
    slots: {
      gazeSubject: 'her gaze|his gaze|their gaze|her eyes|his eyes|their eyes|his gold eyes|her almond eyes',
      gazeVerb: 'fell to|moved to|went to|darted across|measured|searched|tracked',
      movementVerb: 'moved|went|traveled|shifted',
      gazeTarget: 'the ground|the floor|the yard|the room|the door|the window|the street|the shadows|the rooftops|the line of small chests|the dark rim of the clay',
      humanSubject: 'he|she|they|we|the group|cassia|arden|the cubs',
      possessive: 'her|his|their|my',
      objectSubject: 'the trail|the badge|the line|the print|the prints',
    },
  },
  'generic-lesson-extraction': {
    mode: 'full', most: 12,
    templates: `the {summaryNoun} {linkingVerb} {thinComplement}|the {summaryNoun} {linkingVerb} simple|the {summaryNoun} {linkingVerb} not {heroicComplement}|the {summaryNoun} {linkingVerb} usually {thinComplement}`,
    slots: {
      summaryNoun: 'lesson|answer|fix|point|move|strategy|trick|truth|work|practice|solution|pattern|result|difference|takeaway|message',
      linkingVerb: 'is|was|becomes|became|remains|stays',
      thinComplement: 'simple|small|boring|plain|clear|obvious|consistency|practice|patience|repair|attention|discipline|repetition|a smaller move|a quieter practice|a steadier rhythm',
      heroicComplement: 'heroic|dramatic|complicated|mysterious|glamorous|magical',
    },
  },
  'generic-pressure-or-stakes': {
    mode: 'contains', most: 80, broad: true,
    templates: `{stakesSubject} {linkingVerb} {thinStakesComplement}|{stakesSubject} {pressureVerb} {weakPlace}|{genericSubject} {stakesVerb} {weakDegree}|{pressureSubject} {pressureVerb} {weakPlace}`,
    slots: {
      stakesSubject: 'the stakes|the pressure|the weight|the cost|the risk|the burden|the choice|the decision|the moment|the work',
      genericSubject: 'it|this|that|everything|the moment|the work|the decision|the choice',
      pressureSubject: 'pressure|a pressure|weight|a weight|tension|a tension|stress|a stress',
      linkingVerb: 'was|is|felt|became|seemed|remained',
      thinStakesComplement: 'real|high|heavy|different|harder|clear|not small|bigger than expected|hard to ignore|more than symbolic',
      pressureVerb: 'sat|hung|settled|built|grew|landed|returned',
      weakPlace: 'in the room|between them|around them|over the table|in the air|there|again',
      stakesVerb: 'mattered|counted|weighed|landed|changed things',
      weakDegree: 'now|then|more|a lot|in the end|after that',
    },
  },
  'generic-realization': {
    mode: 'contains', most: 80, broad: true,
    templates: `{humanSubject} {realizationVerb} {genericObject}|{humanSubject} {realizationVerb} that {genericSubject} {thinPredicate}|{realizationSubject} {linkingVerb} {thinComplement}|
{humanSubject} finally {realizationVerb}`,
    slots: {
      humanSubject: 'he|she|they|we|i|the team|the group|the couple|the manager|the parent|the child|everyone|someone',
      realizationVerb: 'realized|understood|saw|noticed|learned|recognized|remembered|accepted|knew|felt',
      genericObject: 'the truth|the pattern|the point|the lesson|the answer|what mattered|what had changed|what was happening|why it mattered',
      genericSubject: 'things|everything|it|this|that|the work|the process|the relationship|the moment',
      thinPredicate: 'was different|had changed|mattered|was harder|was simple|was not simple|would take time|was the point',
      realizationSubject: 'the realization|the lesson|the truth|the answer|the point',
      linkingVerb: 'was|is|became|remained',
      thinComplement: 'simple|clear|harder|different|the point|the lesson|what mattered',
    },
  },
  'hollow-significance': {
    mode: 'contains', most: 36, broad: true,
    templates: `full: {bareSubject} {bareSignificanceVerb}|{deicticSubject} {significanceVerb} {intensifier}|{summarySubject} {linkingVerb} {importanceComplement}|
the {thinModifier} {summaryNoun} {linkingVerb} {weakJudgment}|the {thinModifier} {summaryNoun} {linkingVerb} not {weakJudgment}|{summarySubject} {linkingVerb} {weakJudgment}|
{summarySubject} {linkingVerb} not {weakJudgment}|{summarySubject} {feelingVerb} {weakJudgment}|{summarySubject} {changeVerb} {weakJudgment}|
{abstractSubject} now has {abstractPlural} and the {abstractPlural} can {weakVerb}|{abstractSubject} still has work to do|{summarySubject} {linkingVerb} the part that {stickVerb}|
{deicticSubject} {changePhrase}|full: {totalImpactSubject} {totalImpactVerb} {totalImpactObject}|full: {totalImpactSubject} {differenceVerb} all the difference`,
    slots: {
      deicticSubject: 'this|that|it|this part|that part|this moment|that moment|this change|that change|this result|that result',
      summarySubject: `the result|the lesson|the point|the answer|the shift|the move|the work|the change|the thing|the part|the detail|the truth|the difference|the problem|the fix|the boring fix|the question|
the audit question|the report|the spreadsheet|the decision|the decisions|the layer|the missing layer|the strategy|the plan|the content|the useful work|the glamorous work|the second one|the first one`,
      abstractSubject: 'visibility|search|content|structured data|the page|the strategy',
      abstractPlural: 'layers|parts|signals|surfaces|questions',
      weakVerb: 'disagree|shift|change|compete',
      thinModifier: 'boring|simple|obvious|practical|useful|honest|real|glamorous',
      summaryNoun: 'answer|audit|change|decision|fix|idea|move|option|plan|question|report|strategy|version|work',
      significanceVerb: 'mattered|counts|sticks|lasts|helps|worked|changed|landed',
      linkingVerb: 'is|was|became|remained',
      importanceComplement: `what mattered|the key|the point|the part that matters|the part that sticks|the useful part|the real work|where it starts|where things change|the right one|the wrong one|the whole report|page judgment|
raw material`,
      weakJudgment: 'simple|precise|worse|better|clear|unclear|useful|useless|right|wrong|glamorous|less glamorous|more practical|more useful|more honest|often the right one|the right one|the wrong one',
      feelingVerb: 'feels|felt|looks|looked|sounds|sounded',
      changeVerb: 'gets|got|becomes|became|changes|changed',
      stickVerb: 'sticks|matters|lasts|changes|helps|works',
      changePhrase: 'changed everything|made the difference|helped a lot|mattered more than it seemed|stuck with them',
      totalImpactSubject: `this shift|that shift|the shift|this change|that change|the change|this decision|that decision|the decision|this move|that move|the move|this experience|that experience|the experience|this result|
that result|the result`,
      totalImpactVerb: 'changed|changes|transformed|transforms|reshaped|reshapes',
      totalImpactObject: 'everything|the whole picture',
      differenceVerb: 'made|makes',
      intensifier: 'more than it seemed|more than expected|more than anyone knew|in the end|after all|a lot',
      bareSubject: `that|this|it|that part|this part|that difference|this difference|the difference|the distinction|that distinction|this distinction|the detail|that detail|this detail|the gap|that gap|this gap|the order|
the timing|the framing|the wording`,
      bareSignificanceVerb: 'matters|mattered|counts|counted|sticks|stuck|lasts|lasted|lands|landed|holds|held',
    },
  },
  'low-information-physical-blocking': {
    mode: 'full', most: 12,
    templates: `{humanSubject} {weakAdverb} {bodyVerb} {weakLocative}|{humanSubject} {bodyVerb} {weakLocative}|{humanSubject} {bodyVerb} and {bodyVerb} {weakLocative}|
{humanSubject} {bodyVerb} from {genericFace} to {genericFace}`,
    slots: {
      humanSubject: 'he|she|they|we|i|the man|the woman|the person|the kid|the child|the team|the group|the manager|the teacher|the parent|the doctor|the engineer|the couple|everyone|someone',
      weakAdverb: 'just|simply|quietly|silently|slowly|finally|only|still',
      bodyVerb: 'stood|sat|looked|turned|walked|stared|paused|waited|nodded|smiled|blinked|breathed|glanced|shifted|stepped|moved',
      weakLocative: 'there|around|back|away|down|up|over|again|for a moment|in place|at each other|toward the door|into the room',
      genericFace: 'one face|another face|the others|each other|the room|the table|the floor|the door',
    },
  },
  'missing-conversation-plan': {
    mode: 'contains', most: 28,
    templates: `the {planNoun} is missing the {abstractObject} after the {triggerNoun}|the {planNoun} is missing the {abstractObject} beyond the {triggerNoun}|
the {planNoun} lacks the {abstractObject} after the {triggerNoun}`,
    slots: {
      planNoun: 'content plan|page plan|keyword plan|seo plan|strategy',
      abstractObject: 'conversation|conversation path|journey|next step|follow up path',
      triggerNoun: 'query|search|click|first question',
    },
  },
  'point-is-frame': {
    mode: 'contains', most: 80,
    templates: `the {summaryNoun} {linkingVerb} to {abstractAction}|the {summaryNoun} {linkingVerb} not {abstractNoun}|the {summaryNoun} {linkingVerb} not to {abstractAction}|
the {summaryNoun} {linkingVerb} {thinComplement}|the {summaryNoun} was not {abstractNoun} for its own sake`,
    slots: {
      summaryNoun: 'point|lesson|truth|answer|invitation|goal|work',
      linkingVerb: 'is|was',
      abstractAction: 'be honest|be perfect|begin|listen|remember|return|trust|notice|choose clarity|be loyal to what is familiar',
      abstractNoun: 'performance|perfection|revelation|escape|achievement|control|strategy|a thunderclap|the feature set',
      thinComplement: 'simple|clear|enough|the work|the practice|the shift|what matters',
    },
  },
  'puffery-evaluative-claim': {
    mode: 'full', most: 12, broad: true,
    templates: `the {prestigeRole} {impactVerb} the {genericObject} forever|the {productSubject} represents an unprecedented {breakthroughNoun}|the {productSubject} is a masterpiece of {domainNoun}|
the {eventSubject} created the best version of the {workflowNoun}|the golden standard for {domainNoun} has arrived|the {eventSubject} marks a very special achievement|
the {actorSubject} delivered excellent infrastructure for every user|the {documentSubject} clearly demonstrates the {importanceNoun} of the {strategyNoun}|
the {documentSubject} shows the {importanceNoun} of the {strategyNoun}|the {eventSubject} was a remarkable success|the {productSubject} is a visionary approach to {domainNoun}|
the {eventSubject} had a devastating impact on the {genericObject}|the {comparativeSubject} is {comparativeJudgment}|{abstractPersonifiedSubject} has a poor {businessMetric} in {businessDomain}`,
    slots: {
      prestigeRole: 'renowned architect|renowned researcher|esteemed researcher|famous founder|famous architect',
      impactVerb: 'changed|transformed|reshaped|redefined',
      genericObject: 'city|field|industry|workflow|world',
      productSubject: 'product|platform|tool|system|service',
      breakthroughNoun: 'breakthrough|achievement|advance|milestone',
      domainNoun: 'automation|education|modern design|operations',
      eventSubject: 'launch|release|update|rollout',
      workflowNoun: 'workflow|process|system|platform',
      actorSubject: 'team|company|group|organization',
      documentSubject: 'report|article|study|analysis|memo',
      importanceNoun: 'crucial importance|critical importance|vital importance|significant value',
      strategyNoun: 'strategy|approach|method|framework|plan',
      comparativeSubject: 'first one|second one|first version|second version|first option|second option|first approach|second approach',
      comparativeJudgment: 'less glamorous|more glamorous|more useful|less useful|more practical|less practical|more honest|less honest',
      abstractPersonifiedSubject: 'glamour|activity|diagnosis|specificity|engagement|visibility|content|strategy',
      businessMetric: 'conversion rate|return|payoff|signal|yield',
      businessDomain: 'technical audits|content strategy|search|seo|ai search|consulting|marketing',
    },
  },
  'real-work-begins': {
    mode: 'contains', most: 80, broad: true,
    templates: `{workSubject} {startVerb}|{workSubject} {startVerb} when {genericSubject} {abstractAction}|{workSubject} {startVerb} after {abstractEvent} {fadesVerb}|where {workSubject} {startVerb}|
that was where {workSubject} {pastStartVerb}`,
    slots: {
      workSubject: 'the real work|the actual work|the deeper work|the hard work|the honest work|the inner work',
      startVerb: 'begins|starts|happens|lives',
      pastStartVerb: 'began|started|happened|lived',
      genericSubject: 'we|you|they|people|the team',
      abstractAction: 'start naming what matters|stop hiding behind noise|learn to listen|choose clarity|do the hard thing|tell the truth|return to the practice',
      abstractEvent: 'the excitement|the noise|the moment|the launch|the drama|the ceremony',
      fadesVerb: 'fades|settles|ends|passes',
    },
  },
  'recursive-meaning-frame': {
    mode: 'contains', most: 42, linked: true,
    templates: `{thinSubject} {importanceVerb} because it {invitationVerb} us to {recursiveVerb} what {importanceVerb}|{thinSubject} {workVerb} {abstractSpace} for more {thinAdjective} {thinObject}|
{thinSubject} is not about {thinObject} it is about {becomingFrame}|{thinSubject} is trying to tell a {biggerStory} about what it means to {emptyMotion}|
{thinSubject} asks us to {softAction} the part of us that already {knowingVerb}`,
    slots: {
      thinSubject: 'this moment|the moment|the work|the work ahead|the lesson|the journey|the system|the story|the process|the practice',
      importanceVerb: 'matters|counts',
      invitationVerb: 'invites|asks',
      recursiveVerb: 'rethink|reconsider|remember',
      workVerb: 'opens|creates|makes',
      abstractSpace: 'space|room|permission',
      thinAdjective: 'meaningful|intentional|aligned|human|purposeful',
      thinObject: 'work|lesson|journey|practice|process',
      becomingFrame: 'becoming more aligned with the lesson|becoming available to the work|becoming more human in the process|moving closer to the practice',
      biggerStory: 'bigger story|deeper story|larger story',
      emptyMotion: 'move forward|become aligned|stay human|do the work|meet the moment',
      softAction: 'listen to|trust|make room for|honor',
      knowingVerb: 'knows|understands|remembers',
    },
  },
  'sensory-instead-of-frame': {
    mode: 'full', most: 16,
    templates: `{placeSubject} smelled of {sensoryNoun} and {sensoryNoun} instead of {expectedScent}`,
    slots: {
      placeSubject: 'the courtyard|the yard|the morning yard|the market',
      sensoryNoun: 'disturbed dust|old ash|dry tea|old hemp|smoke|salt',
      expectedScent: 'hot metal|oil|fresh bread|wet stone',
    },
  },
  'silence-as-actor': {
    mode: 'contains', most: 80,
    templates: `{silenceSubject} {linkingVerb} not {thinState}|{silenceSubject} {linkingVerb} {thinState}|{silenceSubject} became {thinState}|{silenceSubject} turned {thinState}|
{deicticSubject} only made {silenceSubject} feel {thinState}|{placeSubject} had gone quiet in {mannerFrame}|{humanSubject} could make {silenceSubject} feel {thinState}`,
    slots: {
      silenceSubject: 'the silence|silence|the quiet|the room|the office|the house|the hall',
      linkingVerb: 'was|felt|became|seemed|looked',
      thinState: 'empty|crowded|deliberate|arranged|heavy|strange|loud|busy|complete',
      deicticSubject: 'this|that|it',
      placeSubject: 'the office|the room|the house|the hall',
      mannerFrame: 'the way offices do|the way rooms do|the way old houses do|the way halls do',
      humanSubject: 'she|he|they|we|the woman|the man',
    },
  },
  'solution-boring-frame': {
    mode: 'contains', most: 40,
    templates: `the {solutionNoun} {linkingVerb} boring|this {solutionNoun} {linkingVerb} boring|the {solutionQualifier} {solutionNoun} {linkingVerb} boring|this {solutionQualifier} {solutionNoun} {linkingVerb} boring`,
    slots: {
      solutionQualifier: 'right|correct|good|better|best|practical|obvious|simple|real|actual',
      solutionNoun: 'answer|approach|check|choice|fix|method|option|plan|principle|recommendation|remedy|response|rule|solution|strategy|tactic|technique',
      linkingVerb: 'is|was|becomes|became|remains|stays',
    },
  },
  'something-shifted': {
    mode: 'full', most: 80,
    templates: `contains: {genericSubject} {changeVerb}|contains: {genericSubject} had {changeVerb}|contains: {genericSubject} in {abstractContainer} had {changeVerb}|
contains: {concreteSubject} did not {changeVerb} but {genericSubject} in it did|contains: {genericSubject} {changeVerb} when {genericSubject} {abstractAction}|
{diffuseSubject} {weakMannerAdverb} {finiteChange}|{diffuseSubject} {progressiveAuxiliary} {weakMannerAdverb} {progressiveChange}|{diffuseSubject} {perfectAuxiliary} {weakMannerAdverb} {pastChange}|
{diffuseSubject} {finiteChange} {weakMannerAdverb}|{deicticSubject} {weakMannerAdverb} {emptyChangeObject}|{shiftDeterminer} {shiftModifier} shift {emptyShiftPredicate}|
{deicticSubject} {signalVerb} {shiftDeterminer} {shiftModifier} shift`,
    slots: {
      genericSubject: 'something|everything|the room|the day|the moment|the arrangement|the energy|the air|the story',
      changeVerb: 'shifted|changed|moved|turned|crossed a line',
      abstractContainer: 'it|the room|the day|the arrangement|the moment|the house',
      concreteSubject: 'the room|the house|the day|the market|the office',
      abstractAction: 'stopped trying|started listening|chose differently|named the truth|let go',
      diffuseSubject: 'the market|the industry|search|the web|the landscape|the platform|the system|the process|the conversation|the work|the strategy|the model|the product|the category|the space',
      progressiveAuxiliary: 'is|was|has been|had been',
      perfectAuxiliary: 'has|had',
      weakMannerAdverb: 'quietly|silently|subtly|gradually|steadily|almost invisibly|under the surface',
      finiteChange: 'changes|shifts|evolves|transforms|reshapes|redefines|moves|changed|shifted|evolved|transformed|reshaped|redefined|moved',
      pastChange: 'changed|shifted|evolved|transformed|reshaped|redefined|moved',
      progressiveChange: 'changing|shifting|evolving|transforming|reshaping|redefining|moving',
      deicticSubject: 'this|that|it',
      emptyChangeObject: 'changes everything|changes the game|changes the equation|reshapes everything|redefines everything',
      shiftDeterminer: 'a|the|this|that',
      shiftModifier: 'quiet|subtle|broader|meaningful|important|major|fundamental|seismic|structural|profound|significant|notable',
      emptyShiftPredicate: 'is underway|is happening|has begun|is already here|is easy to miss|is hard to ignore|matters|changes everything',
      signalVerb: 'marks|signals|represents|reflects',
    },
  },
  'summary-fog-transition': {
    mode: 'full', most: 12,
    templates: `{summarySpan} was a {fogNoun}`,
    slots: {
      summarySpan: 'the rest of the drill|the rest of the morning|the rest of the walk|the next hour|everything after that|everything after the bell',
      fogNoun: 'blur|haze|fog',
    },
  },
  'truth-answer-moves': {
    mode: 'contains', most: 80, broad: true,
    templates: `{truthSubject} {emergenceVerb}|{truthSubject} had {emergenceVerb}|{truthSubject} starts {motionVerb}|{truthSubject} began to {motionVerb}|{truthSubject} {arrivalVerb} as {abstractForm}|
{humanSubject} checked whether {truthSubject} would be allowed to {thinAction}`,
    slots: {
      truthSubject: 'the truth|the answer|the pattern|the meaning|the lesson|the point',
      emergenceVerb: 'surfaces|surfaced|arrives|arrived|appears|appeared|emerges|emerged',
      motionVerb: 'move|moving around|take shape|show itself|surface|arrive',
      arrivalVerb: 'comes|came|arrives|arrived',
      abstractForm: 'a body sensation|a feeling|a knowing|a quiet answer|a small signal',
      humanSubject: 'he|she|they|we|people',
      thinAction: 'stay small|come out|be seen|matter|arrive',
    },
  },
  'vague-connective-payoff': {
    mode: 'full', most: 12,
    templates: `{payoffOpener} {payoffComplement}|{payoffOpener} where {genericWork} {startVerb}|{payoffOpener} why {genericSubject} {importanceVerb}|{payoffOpener} how {genericChange} {startVerb}|
{plainOpener} why {genericSubject} {importanceVerb}|{plainOpener} where {genericWork} {startVerb}|{plainOpener} how {genericChange} {startVerb}|
{plainOpener} the reason {genericSubject} {importanceVerb}`,
    slots: {
      plainOpener: 'and that is|and this is|that is|this is|which is',
      payoffOpener: 'and that is|and this is|that is|this is|which is|which is why|that is why|this is why|that is where|this is where|that is how|this is how',
      payoffComplement: `where the work begins|where change starts|where things shift|why it matters|why this matters|how change starts|how the work begins|the point|the part that matters|the real work|the reason|the takeaway`,
      genericWork: 'the work|change|the process|the practice|the repair|the lesson|the answer',
      startVerb: 'begins|starts|happens|shows up|takes root',
      genericSubject: 'it|this|that|the work|the lesson|the process|the change|the answer|the focus|the plan|the problem|the report|the signal',
      importanceVerb: 'matters|works|sticks|lasts|counts|changes|changes things',
      genericChange: 'change|repair|progress|growth|trust|clarity',
    },
  },
  'vague-summary-cost': {
    mode: 'contains', most: 28, linked: true,
    templates: `{summarySubject} gets {costAdjective} when {ignoranceSubject} {knowledgeVerb} which {problemNoun} they are {workVerb}|
{summarySubject} gets {costAdjective} when {ignoranceSubject} {knowledgeVerb} what {problemNoun} they are {workVerb}`,
    slots: {
      summarySubject: 'all of that|all this|all that',
      costAdjective: 'expensive|costly|wasteful|slow',
      ignoranceSubject: 'nobody|no one',
      knowledgeVerb: 'knows|understands',
      problemNoun: 'problem|issue|question',
      workVerb: 'solving|answering|fixing',
    },
  },
  'vague-threshold-change': {
    mode: 'full', most: 12, broad: true,
    templates: `{genericSubject} {thresholdVerb} {evaluativeComplement}|{genericSubject} {thresholdVerb} {comparativeComplement}|{genericSubject} {feelingVerb} {evaluativeComplement}|
{genericSubject} {thresholdVerb} {weakDegree} {evaluativeComplement}|contains: {effortAux} more {effortNoun} to {findVerb}|contains: {effortAux} {comparativeEffort} to {findVerb}`,
    slots: {
      genericSubject: `things|everything|something|it|this|that|the work|the process|the conversation|the situation|the day|the moment|the path|the choice|the problem|the fix|the report|the spreadsheet|the decision|
the decisions|the audit|the strategy|the plan|the content|the page|the post|the source|the signal|the surface|the question`,
      thresholdVerb: 'got|became|grew|turned|seemed|stayed|remained|get|gets',
      feelingVerb: 'feels|felt|looks|looked|sounds|sounded|seems|seemed',
      evaluativeComplement: 'different|better|worse|harder|easier|clearer|messier|heavier|lighter|stranger|simpler|complicated|possible|real|precise|thin|useful|useless|weak|strong|expensive|generic|specific',
      comparativeComplement: 'more real|more possible|more complicated|less certain|less simple|harder to ignore|easier to see|clearer than before',
      weakDegree: 'a little|somewhat|kind of|more|less|slightly|quietly',
      effortAux: 'can take|takes|took|will take|would take|tends to take|may take|might take|is|was|are|were|can be|tends to be',
      effortNoun: 'work|time|effort|digging|patience|care|thought|attention',
      comparativeEffort: 'harder|tougher|trickier|slower|easier|quicker|simpler',
      findVerb: 'find|spot|see|fix|diagnose|notice|uncover|reach|get to|get right|pin down|untangle',
    },
  },
};
