// Each heading of humanizer-de and klartext with a rule: a text that this rule finds, and texts that it leaves alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine } from '../src/engine.js';

const json = (name) => JSON.parse(readFileSync(new URL(`../rules/built/${name}.json`, import.meta.url), 'utf8'));
const [rules, coverage] = [[...json('any'), ...json('de')], json('coverage')];

/** The examples of docs/research-sources-decisions.md, part 5. " / " separates two lines. */
const EXAMPLES = {
  'humanizer-de': {
    1: 'Das Denkmal steht als Zeugnis für den Mut der Stadt.',
    2: 'Die atemberaubende Altstadt lohnt sich.',
    3: 'Es ist wichtig zu bemerken, dass die Zahl stieg.',
    4: 'Außerdem ist es neu. Zudem ist es billig.',
    5: 'Es gibt drei Schulen. Insgesamt ist die Stadt gut versorgt.',
    6: '## Fazit',
    7: 'Trotz seiner Erfolge steht der Verein vor Herausforderungen.',
    8: 'Das ist nicht nur ein Werkzeug, sondern auch eine Haltung.',
    9: 'Der Plan ist mutig, klar und günstig.',
    10: 'Die Zahlen steigen, den Trend hervorhebend.',
    11: 'Branchenberichte zeigen, dass der Markt wächst.',
    12: 'Von klein bis groß sind alle dabei.',
    13: '**Ziel**, **Plan**, **Team**, **Zeit**, **Geld**',
    15: '## 🎓 Bildung',
    16: 'Der Plan – neu – gilt – ab Mai – für alle – sofort.',
    17: 'Mit freundlichen Grüßen',
    18: 'Ich hoffe, das hilft!',
    19: 'Bis zu meinem letzten Update gab es drei Werke.',
    20: 'Als KI-Sprachmodell kann ich das nicht beurteilen.',
    21: 'Sehr geehrte Frau [Name einfügen]',
    22: 'Quelle: https://duckduckgo.com/?q=hafen',
    24: 'Der Hafen wächst. [cite: 1]',
    27: 'Abgerufen am January 1, 2024.',
    28: '[[Category:German Writers]]',
    29: 'Die Gründung der Stadt war',
    31: 'Ich habe einen Absatz über den Hafen ergänzt.',
    32: 'Im Kern geht es um Vertrauen.',
    33: 'Schauen wir uns an, wie das geht.',
    34: '## Tempo / Tempo zählt.',
    35: 'Aber was bedeutet das für die Stadt?',
    36: 'Seit Anbeginn der Zivilisation handeln Menschen.',
    37: 'In der heutigen digitalen Welt zählt jede Seite.',
    38: 'Die Möglichkeiten sind grenzenlos.',
    39: 'Der Bericht wird geprüft.',
    40: 'Wenn das stimmt und wenn es hält, sofern niemand widerspricht, gilt es.',
    41: 'Das hat die Arbeit zweifellos verändert.',
    43: 'Ha\u200Bfen',
    45: 'Am Ende des Tages zählt das Ergebnis.',
    46: 'Er sagte „Hallo” und ging.',
    48: 'Der Anteil liegt bei 3.5 Prozent.',
    49: 'Das ist Martin\'s Profil.',
    50: '- Obst. / - Brot / - Käse.',
    52: 'Die Suche wurde jetzt ergänzt.',
    53: 'Über die frühen Jahre ist wenig bekannt.',
    54: '## Archive: die zweite Zeitbombe / ## Daten: der neue Hafen',
    55: 'Das Team las den Bericht. Die Chefin prüfte alle Zahlen. Der Rat wählte einen Termin. Die Firma baute ein Lager. Das Amt gab die Erlaubnis. Der Bus fuhr zum Hafen. Die Stadt zahlte die Miete. Der Verein bekam neue Räume.',
    56: 'Vertrauen ist die Währung der Zusammenarbeit.',
    57: '## Installation / #### Voraussetzungen',
    58: 'Maßnahmen, Aspekte und Lösungen stehen im Plan.',
    59: 'Ehrlich gesagt: Mir ist genau das passiert.',
    61: 'Es regnet. Es stürmt. / Es schneit. Es taut. / Es friert. Es hagelt. / Es donnert. Es blitzt.',
    64: 'Wir beleuchten das spannende, vielschichtige Thema.',
    65: 'Das Haus dient als Büro. Es fungiert als Lager.',
    66: 'Wir waren früh fertig, was die Effizienz unterstreicht.',
    67: 'Was fehlte, war Zeit. Was half, war Ruhe.',
    68: 'Es geht weniger um Tempo als vielmehr um Ruhe.',
    71: 'Genauer gesagt war es in vielerlei Hinsicht gut.',
    72: 'Du bist nicht zu sensibel.',
  },
  'klartext': {
    1: 'Das Amt ebnet den Weg für neue Zahlen.',
    2: 'Sie hat eine aktive Social-Media-Präsenz.',
    3: 'Das Dach ist grün, was die Vielfalt verdeutlicht.',
    4: 'Das Dorf liegt eingebettet in Hügel.',
    5: 'Experten sind sich einig, dass es hilft.',
    6: 'Es bleibt abzuwarten, ob das gelingt.',
    7: 'Das Angebot ist facettenreich.',
    8: 'Die Durchführung von Tests dauert.',
    9: 'Der Start gelang, jedoch spät.',
    10: 'die Prüfung der Folgen des Urteils des Gerichts',
    11: 'Diesbezüglich gibt es seitens der Leitung nichts.',
    12: 'Sowohl A als auch B helfen sowohl C als auch D.',
    13: 'Im Bereich Ernährung gibt es viele Aspekte.',
    14: 'Darüber hinaus gibt es eine Suche.',
    16: 'Es ist nicht bloß ein Lied, es ist ein Zeichen.',
    17: 'Es gibt Vorträge, Debatten und Kontakte.',
    19: 'Vom Urknall bis zum Frühstück erklärt er alles.',
    20: 'Es wurde festgestellt, dass Daten fehlen.',
    21: 'Er kam – und ging.',
    22: 'Wir nutzen **OKRs**, **KPIs** und **BSC**.',
    23: '- **Leistung:** besser / - **Sicherheit:** höher',
    24: '🚀 Start im Herbst',
    26: '## Tempo / Tempo ist wichtig.',
    27: 'Ein datengetriebener, praxisnaher Ansatz.',
    28: 'Lassen Sie es mich wissen.',
    29: 'Soweit bekannt, wurde die Firma 1994 gegründet.',
    30: 'Das ist eine ausgezeichnete Frage!',
    31: 'Ohne weitere Umschweife: die Zahlen.',
    32: 'Was wirklich zählt, ist Ruhe.',
    34: 'Aufgrund der Tatsache, dass es regnete, blieben wir.',
    35: 'Es könnte möglicherweise unter Umständen helfen.',
    36: 'Es stehen spannende Zeiten bevor.',
  },
};

/** The lines of a note. "#" starts a heading, "-" a list item, and "**" stands on both sides of bold text. */
const note = (text) => text.split(' / ').map((line, i) => {
  const [, hashes, dash, rest] = /^(?:(#+) |(- ))?(.*)$/.exec(line);
  const bold = [];
  const plain = rest.replace(/\*\*(.+?)\*\*/g, (_, inside, at) => {
    const start = at - 4 * bold.length;
    bold.push([start, start + inside.length]);
    return inside;
  });
  return { id: String(i), type: hashes ? 'heading' : dash ? 'ulist' : 'text', level: hashes?.length ?? 0, depth: 0, text: plain, bold };
});

/** The marked texts of some rules in a note. */
function found(ids, text) {
  const engine = createEngine({ rules: rules.filter((r) => ids.includes(r.id)), groups: {}, language: 'de', onFail: assert.fail });
  const lines = note(text);
  const texts = lines.map((l) => l.text);
  const whole = engine.note(lines).flatMap(({ id, matches }) => matches.map((m) => [texts[id], m]));
  return [...engine.lines(texts).flatMap((matches, i) => matches.map((m) => [texts[i], m])), ...whole].map(([line, m]) => line.slice(m.offset, m.offset + m.length));
}

test('each heading with a rule finds its example', () => {
  for (const [source, examples] of Object.entries(EXAMPLES)) {
    const covered = Object.keys(coverage).filter((id) => id.startsWith(`${source}:`) && coverage[id].rules).map((id) => id.split(':')[2]).sort((a, b) => a - b);
    assert.deepEqual(covered, Object.keys(examples), `each heading of ${source} with a rule has an example`);
    for (const [number, text] of Object.entries(examples)) assert.notDeepEqual(found(coverage[`${source}:heading:${number}`].rules, text), [], `${source} ${number}: ${text}`);
  }
});

/** A text for each rule for one line that has almost its words, or its words with another meaning. */
const CLEAN = {
  'big-meaning': 'Das Denkmal steht vor dem Rathaus und spielt im Film eine Rolle. Das ist ein für alle Mal vorbei. Das ist ein für uns neues Thema.',
  advertising: 'Das Leben im Herzogtum war hart.',
  'announced-importance': 'Es ist wichtig, dass wir Wasser trinken.',
  'summary-start': 'Die drei Schulen haben insgesamt 900 Schüler.',
  'conclusion-line': 'Das Fazit steht im Bericht.',
  'although-frame': 'Trotz des Regens gingen wir. Der Bus steht vor der Tür.',
  'negative-parallel': 'Wir kommen nicht am Montag, weil kein Zug fährt.',
  'empty-participle': 'Der Bericht hebt den Trend hervor.',
  'vague-source': 'Die Studie von Meier zeigt, dass der Markt wächst.',
  'false-range': 'Der Laden hat von Montag bis Freitag und von 9 bis 17 Uhr offen. Von zwei bis vier kommen vom Hafen aus bis zu drei Busse. Der Weg vom Mittelalter bis zum 16. Jahrhundert ist weit. Das gilt von klein bis hin zu Montag.',
  'added-analysis': 'Wir sahen, was der Plan kostet. Die Karte zeigt den Hafen. Wir prüfen, was der Test zeigt. Er prüft, was das Foto zeigt.',
  'comparison-frame': 'Der Turm ist höher als das Haus. Es kamen mehr Räder als Autos.',
  letter: 'Der Betreff fehlt. Viele danken für das Fest.',
  chatbot: 'Das ist natürlich gut. Sie haben recht. Die Frage ist offen.',
  'knowledge-limit': 'Der Stand der Arbeiten ist gut. Er stand 2024 dort.',
  refusal: 'Die KI ist ein Modell. Es tut mir leid.',
  placeholder: 'Siehe [1] und [Anhang].',
  'tool-mark': 'Wir tun das in Runde 3 [1]. {{cite web|url=x}} steht im Text.',
  'plus-mark': 'Es gilt A+ und 3+4.',
  'english-date': 'Abgerufen am 1. Januar 2024.',
  'decimal-point': 'Der Anteil liegt bei 3,5 Prozent. Version 3.5 kostet 1.500 Euro.',
  'wiki-category': '[[Kategorie:Autor]]',
  'own-changes': 'Ich habe den Absatz gelesen.',
  'false-depth': 'Die Kernfrage ist offen.',
  announcement: 'Wir schauen den Film und kommen später.',
  'fake-question': 'Was kostet das?',
  'since-ever': 'Seit 1990 gibt es das Amt.',
  'todays-world': 'In der heutigen Sitzung ging es um Geld.',
  'hopeful-ending': 'Die Weichen im Bahnhof sind neu.',
  challenges: 'Der Bus steht vor der Schule.',
  'change-story': 'Die Suche findet jetzt mehr.',
  aphorism: 'Die Sprache der Kelten ist die älteste.',
  'split-sentences': 'Was fehlte, war Zeit.',
  'late-nuance': 'Das ist nicht genau.',
  'wrong-certainty': 'Das Haus wurde verändert.',
  speculation: 'Sie wuchs in Bonn auf.',
  'forced-closeness': 'Der Spoiler am Auto ist neu. Er ist ehrlich.',
  comfort: 'Du bist nicht zu spät.',
  'english-phrase': 'Am Ende des Monats zählt das Ergebnis.',
  'wrong-closing-quote': 'Er sagte „Hallo“ und "Tschüss" und ging. / „Ein 27" Monitor“ steht dort.',
  apostrophe: "Geht's gut? Das ist Max' Rad. Wir essen bei McDonald's. Sag's ihm. Gab's Kuchen? Wär's gut? Aber Sag's ihm.",
  'coverage-claim': 'Die Medien berichten.',
  'chatbot-word': 'Der Landschaftspark ist gut.',
  'noun-phrase': 'Die Durchführung dauert.',
  'stiff-but': 'Es ist neu, aber teuer.',
  'genitive-chain': 'Die Prüfung der Folgen des Urteils dauert, der Rat und der Bund warten.',
  'office-word': 'Wir reden über das Geld.',
  'both-and-twice': 'Sowohl A als auch B helfen.',
  'abstract-word': 'Der Bereichsleiter kommt.',
  'listing-start': 'Es gibt zudem eine Suche.',
  'trend-word': 'Das Team hat Daten.',
  'filler-phrase': 'Die Tatsache ist bekannt.',
};

test('each rule for one line leaves a similar text alone', () => {
  const own = rules.filter((r) => r.line && r.from.some((id) => /^(?:humanizer-de|klartext):/.test(id)));
  assert.deepEqual(own.map((r) => r.id).sort(), Object.keys(CLEAN).map((id) => `de.${id}`).sort());
  for (const [id, text] of Object.entries(CLEAN)) assert.deepEqual(found([`de.${id}`], text), [], `${id}: ${text}`);
});

test('a narrowed rule still finds what it is for', () => {
  const finds = {
    apostrophe: ["Das ist Martin's Profil."],
    'added-analysis': ['Das Ergebnis war eindeutig, was der Bericht belegt.'],
    'wrong-closing-quote': ['„Ein 27" Monitor”', '„Im Jahr 2020”'],
    'false-range': ['von klein bis hin zu allem', 'von klein bis zum Hafen', 'von klein bis hin', 'von Rom bis Paris bis Montag'],
  };
  for (const [id, texts] of Object.entries(finds)) for (const text of texts) assert.notDeepEqual(found([`de.${id}`], text), [], `${id}: ${text}`);
  for (const text of ['von klein bis zu Montag', 'von klein bis zu 5']) assert.deepEqual(found(['de.false-range'], text), [], text);
});
