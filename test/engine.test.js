import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine } from '../src/engine.js';

const groups = { wordy: 'Wordy phrases' };
/** The marked texts that one rule finds in one line. */
const find = (rule, text) => createEngine({ rules: [{ id: 'en.x', group: 'wordy', ...rule }], groups, language: 'en' })
  .lines([text])[0].map((m) => text.slice(m.offset, m.offset + m.length));

test('a word pattern gives a match in the form of a LanguageTool server', () => {
  const engine = createEngine({ rules: [{ id: 'en.in-order-to', group: 'wordy', pattern: ['in', 'order', 'to'] }], groups, language: 'en' });
  assert.deepEqual(engine.lines(['Plain text.', 'We go in order to win.', '']), [[], [{
    offset: 6, length: 11, message: 'Wordy phrases: consider another word for "in order to".', replacements: [],
    rule: { id: 'en.in-order-to', category: { id: 'wordy', name: 'Wordy phrases' } },
  }], []]);
});

test('a pattern fits in any case, with any spaces, more than once, and only whole words', () => {
  const rule = { pattern: ['in', 'order', 'to'] };
  assert.deepEqual(find(rule, 'IN  Order to go. In order to stay, in order tomorrow, reorder to.'), ['IN  Order to', 'In order to']);
  assert.deepEqual(find({ pattern: ['Trojan', 'horse'] }, 'A trojan horse.'), ['trojan horse']);
});

test('a match stays inside one sentence, and no pattern fits the mark of a link', () => {
  assert.deepEqual(find({ pattern: ['all', '.', 'of'] }, 'We saw all. Of course.'), []);
  assert.deepEqual(find({ pattern: ['a', 'seg'] }, 'a <seg/>'), []);
});

test('a position can list several words', () => {
  assert.deepEqual(find({ pattern: ['there', { word: ['is', 'are'] }] }, 'There are two, there is one, there was.'), ['There are', 'there is']);
});

test('a position can want the same letters, beside words that fit in any case', () => {
  const rule = { pattern: ['has', { word: [{ is: ['ADD', 'Md'] }, 'ocd'] }] };
  assert.deepEqual(find(rule, 'He has ADD, she has add, one has Add, one HAS Md, one has MD, and one has Ocd.'), ['has ADD', 'HAS Md', 'has Ocd']);
  assert.deepEqual(find({ pattern: ['add'], not: [['to', { word: [{ is: ['ADD'] }] }]] }, 'To ADD, to add.'), ['add']);
});

test('an expression that fits every word needs a word, so it fits nothing before or after the sentence', () => {
  const any = { word: [{ re: '[\\p{L}\\p{N}].*' }] };
  assert.deepEqual(find({ pattern: ['father', 'of', any] }, 'The father of modern art is the father of'), ['father of modern']);
  assert.deepEqual(find({ pattern: ['father'], not: [['father', any]] }, 'The father'), ['father']);
});

test('a "line" rule searches in any case inside words, and an exception that it touches stops it', () => {
  const rule = { line: '\\b\\w{2,}wise\\b', not: ['\\bclockwise\\b'] };
  assert.deepEqual(find(rule, 'Healthwise, ÄRZTEWISE, clockwise, pricewise. A wise man, twowiser, price-wise.'), ['Healthwise', 'ÄRZTEWISE', 'pricewise']);
  const [found] = createEngine({ rules: [{ id: 'en.x', group: 'wordy', ...rule, message: 'On "{text}": avoid.' }], groups, language: 'en' }).lines(['Go pricewise.'])[0];
  assert.deepEqual(found, { offset: 3, length: 9, message: 'On "pricewise": avoid.', replacements: [], rule: { id: 'en.x', category: { id: 'wordy', name: 'Wordy phrases' } } });
});

test('a "line" rule with "case" wants the same letters, also in its exceptions', () => {
  const rule = { line: '[A-Z]{2}s', not: ['ABs'], case: true };
  assert.deepEqual(find(rule, 'ABs CDs cds'), ['CDs']);
});

test('a "line" rule finds nothing that touches a link, an address or a path', () => {
  const rule = { line: 'price\\w*' };
  assert.deepEqual(find(rule, 'See src/old/pricewise.js, <seg/>pricelist, www.price.com and the price.'), ['pricelist', 'price']);
  assert.deepEqual(find({ line: 'the .*wise' }, 'the <seg/> pricewise'), []);
});

test('of a "line" rule and a word pattern on the same words, one finding stays: the longer one', () => {
  const rules = [{ id: 'en.a', group: 'wordy', line: 'the price\\w*' }, { id: 'en.b', group: 'wordy', pattern: ['the'] }];
  assert.deepEqual(createEngine({ rules, groups, language: 'en' }).lines(['Take the pricewise.'])[0].map((m) => m.rule.id), ['en.a']);
});

test('a contraction fits with both apostrophes', () => {
  assert.deepEqual(find({ pattern: ['is', "n't"] }, "It isn't, it isn’t."), ["isn't", 'isn’t']);
});

test('the start of a sentence is a position, and a match does not mark it', () => {
  assert.deepEqual(find({ pattern: [{ word: [{ at: 'start' }] }, 'so'] }, 'So we go, so what. So be it.'), ['So', 'So']);
});

test('an exception that shares a word with the match gives no finding', () => {
  const rule = { pattern: ['many'], not: [['too', 'many']] };
  assert.deepEqual(find(rule, 'Too many, many, too many and many more.'), ['many', 'many']);
});

test('rules that need the same word all run', () => {
  const rules = [['order'], ['in', 'order', 'to'], ['order', 'to']].map((pattern, i) => ({ id: `en.${i}`, group: 'wordy', pattern }));
  assert.deepEqual(createEngine({ rules, groups, language: 'en' }).lines(['In order to go, order to, order'])[0].map((m) => m.rule.id), ['en.1', 'en.2', 'en.0']);
});

test('a rule that throws is reported once and not used again, and the other rules still run', () => {
  const failed = [];
  const works = { id: 'en.in-order-to', group: 'wordy', pattern: ['in', 'order', 'to'] };
  const engine = createEngine({ rules: [
    { id: 'en.unreadable', group: 'wordy', pattern: null },
    { id: 'en.throws', get group() { throw new Error('broken'); }, pattern: ['order'] },
    works,
  ], groups, language: 'en', onFail: (id) => failed.push(id) });
  assert.deepEqual(engine.lines(['In order to win.', 'In order to go.']).map((l) => l.map((m) => m.rule.id)), [['en.in-order-to'], ['en.in-order-to']]);
  assert.deepEqual(failed, ['en.unreadable', 'en.throws']);
});

/** What one rule offers in one line: the replacements of each finding. */
const offers = (pattern, fix, text, language = 'en') => createEngine({ rules: [{ id: 'x', group: 'wordy', pattern: pattern.split(' '), fix: [].concat(fix) }], groups, language })
  .lines([text])[0].map((m) => m.replacements.map((r) => r.value));

test('a replacement can take the words of the match, change them with "find" and "put", and set their letters', () => {
  const change = (fix, texts, pattern = [{ word: ['front-end', 'front-ends'] }]) => texts.map((text) => createEngine({ rules: [{ id: 'x', group: 'wordy', pattern, fix: [fix] }], groups, language: 'en' })
    .lines([`We like ${text} here.`])[0].map((m) => m.replacements.map((r) => r.value).join('|')).join());
  const part = { n: 1, find: 'front-end(.*)', put: 'frontend$1' };
  // The replacement copies the form of the match, and "startupper" needs a capital in any case.
  assert.deepEqual(change([part], ['front-ends', 'Front-ends', 'FRONT-ENDS']), ['frontends', 'Frontends', 'FRONTENDS']);
  assert.deepEqual(change([{ ...part, letters: 'startupper' }], ['front-ends']), ['Frontends']);
  // Several parts, one of them the second word.
  assert.deepEqual(change(['front', { n: 2, letters: 'alllower' }], ['front ends', 'Front Ends', 'FRONT ENDS'], ['front', { word: ['end', 'ends'] }]), ['frontends', 'Frontends', 'FRONTENDS']);
  // With "case", the letters must be the same, and the text keeps them. Without it, the text is in lower case.
  const names = [{ word: ['macosx', 'x'] }];
  assert.deepEqual(change([{ n: 1, find: 'OSX', put: 'OS', case: true }], ['macOSX', 'macosx'], names), ['macOS', '']);
  assert.deepEqual(change(['Mac', { n: 1, find: '^MAC', put: '' }], ['macOSX'], names), ['Macosx']);
  for (const [letters, value] of Object.entries({ startupper: 'BIg', startlower: 'bIg', alllower: 'big', allupper: 'BIG', firstupper: 'Big', preserve: 'BIg' })) {
    assert.deepEqual(change(['x ', { n: 1, letters }], ['BIg'], ['big']).map((v) => v.slice(2)), [value], letters);
  }
});

test('a rule about a name writes its letters, and never changes the letters of another name', () => {
  const fix = (pattern, value, text, more) => createEngine({ rules: [{ id: 'x', group: 'wordy', pattern, fix: [value], ...more }], groups, language: 'en' }).lines([text])[0].map((m) => m.replacements.map((r) => r.value).join());
  for (const [text, found] of [['The iphone rings.', ['iPhone']], ['Iphone and IPHONE.', ['iPhone', 'iPhone']], ['An iPhone.', []], ["The iphone's case.", ['iPhone']], ['See src/iphone here.', ['']]]) assert.deepEqual(fix(['iphone'], 'iPhone', text), found, text);
  // It only lowers a capital, also inside a word.
  assert.deepEqual(['We use Webpack.', 'We use WEBPACK, WebPack and webpack.'].map((t) => fix(['webpack'], 'webpack', t)), [['webpack'], ['webpack', 'webpack']]);
  // A capital inside a word marks a name, so a rule about other words says nothing.
  assert.deepEqual(['A DoubleClick banner.', 'A doubleclick.', 'A DOUBLECLICK.'].map((t) => fix(['doubleclick'], 'double-click', t)), [[], ['double-click'], ['DOUBLE-CLICK']]);
  // Another name may take its place.
  assert.deepEqual([fix(['nodejs'], 'Node.js', 'Use NodeJS or nodejs.'), fix(['javascript'], 'JavaScript', 'A JavaScripT.')], [['Node.js', 'Node.js'], ['JavaScript']]);
});

test('an acronym at the start of the match gives no capital inside a sentence', () => {
  const fix = [['cli', 'tool'], 'command-line tool'];
  assert.deepEqual(['We use a CLI tool.', 'CLI tool or not.', 'A CLI TOOL.', 'A Cli tool.'].map((t) => createEngine({ rules: [{ id: 'x', group: 'wordy', pattern: fix[0], fix: [fix[1]] }], groups, language: 'en' }).lines([t])[0][0].replacements[0].value),
    ['command-line tool', 'Command-line tool', 'COMMAND-LINE TOOL', 'Command-line tool']);
});

test('an expression can want the same letters', () => {
  const rule = { pattern: ['internet'], not: [['internet', { word: [{ re: '\\p{Lu}.*', case: true }] }]] };
  assert.deepEqual(find(rule, 'The Internet Archive, the internet archive.'), ['internet']);
});

test('a dot of an abbreviation inside a sentence gives no replacement', () => {
  assert.deepEqual(['Pears, etc.', 'Pears (etc.).', 'Pears, etc. are good.', 'Pears, etc., are good.', 'Pears, etc. We go.'].map((t) => offers('etc', 'and so on', t)), [[['and so on']], [[]], [[]], [[]], [['and so on']]]);
});

test('no replacement that breaks the grammar around it', () => {
  // "must" after a form of "do", "to", a negation or a modal verb.
  const texts = ['It does not require proof.', "You don't require proof.", 'We do require it.', 'To require proof.', 'It may require proof.', "It'll require proof.", 'We require proof.'];
  assert.deepEqual(texts.map((t) => offers('require', 'must', t)), [[[]], [[]], [[]], [[]], [[]], [[]], [['must']]]);
  // A quantity word after "a".
  assert.deepEqual(['We pay a minimum rate.', 'We pay a "minimum" rate.', 'The minimum is one.'].map((t) => offers('minimum', 'least', t)), [[[]], [[]], [['least']]]);
  // After these words, "very" means "the same", so only "very" loses its deletion.
  const very = ['Our very life.', 'The very end.', 'This very day.', 'That very day.', 'It is very good.'];
  assert.deepEqual(very.map((t) => offers('very', '', t)), [[[]], [[]], [[]], [[]], [['']]]);
  assert.deepEqual(offers('currently', '', 'Use the currently active switch.'), [['']]);
});

test('a finding with a replacement names both texts, and one that deletes says so', () => {
  const rules = [{ id: 'en.utilize', group: 'wordy', pattern: ['utilize'], fix: ['use', 'apply'] }, { id: 'en.literally', group: 'wordy', pattern: ['literally'], fix: ['', 'indeed'] }];
  const [found] = createEngine({ rules, groups, language: 'en' }).lines(['We utilize it literally now.']);
  assert.deepEqual(found.map((m) => [m.message, m.replacements]), [
    ['Use "use" instead of "utilize".', [{ value: 'use' }, { value: 'apply' }]],
    ['Delete "literally".', [{ value: '' }, { value: 'indeed' }]],
  ]);
});

test('{text} in the message of a rule is the marked text, and in one of the user it stays', () => {
  const message = 'Consider "$&" instead of "{text}".';
  const messages = (options) => createEngine({ rules: [], groups, language: 'en', ...options }).lines(['A Barman.'])[0].map((m) => m.message);
  assert.deepEqual(messages({ rules: [{ id: 'en.x', group: 'wordy', pattern: ['barman'], message }] }), ['Consider "$&" instead of "Barman".']);
  assert.deepEqual(messages({ own: [{ id: 'own.1', text: 'barman', regex: false, fix: '', message, language: 'any', off: false }] }), [message]);
});

test('a replacement copies the capitals of the match, also inside a sentence', () => {
  const use = (text) => offers('utilize', 'use', text);
  assert.deepEqual(use('Utilize it. UTILIZE it. We utilize it. How to Utilize Tools.'), [['Use'], ['USE'], ['use'], ['Use']]);
  assert.deepEqual(offers('a number of', 'many', 'A number of us. A NUMBER OF us.'), [['Many'], ['MANY']]);
  // One capital letter is not text in capitals.
  assert.deepEqual(offers('a', 'one', 'A house'), [['One']]);
});

test('a name or title of three or more words with a capital gets the finding, but no replacement', () => {
  const often = (text) => offers('frequently', 'often', text);
  assert.deepEqual(['Frequently Asked Questions', 'See the Frequently Asked Questions page.', 'He frequently calls.', 'Frequently he calls Anna Smith.'].map(often), [[[]], [[]], [['often']], [['Often']]]);
  assert.deepEqual([offers('initial', 'first', 'An Initial Public Offering.'), offers('very', '', 'The Very Large Array.'), offers('in order to', 'to', 'Work In Order To Win')], [[[]], [[]], [[]]]);
  // A mark ends the name, and a rule about a name still writes its letters.
  assert.deepEqual([often('Frequently, Anna Smith calls.'), offers('github', 'GitHub', 'Use Github Actions Runner.')], [[['Often']], [['GitHub']]]);
  // The user chose the replacement of an own phrase.
  const own = [{ id: 'own.1', text: 'frequently', regex: false, fix: 'often', message: '', language: 'any', off: false }];
  assert.deepEqual(createEngine({ rules: [], own, groups, language: 'en' }).lines(['Frequently Asked Questions'])[0][0].replacements, [{ value: 'Often' }]);
});

test('a replacement with its own capital keeps its letters, and so does the match in lower case', () => {
  assert.deepEqual(offers('mac', 'macOS', 'Mac and MAC'), [['macOS'], ['macOS']]);
  assert.deepEqual(offers('iphone', 'iPhone', 'Iphone'), [['iPhone']]);
  assert.deepEqual(offers('webpack', 'webpack', 'Use Webpack here.'), [['webpack']]);
});

test('a replacement that changes nothing gives no finding, or is left out beside others', () => {
  assert.deepEqual(offers('iphone', 'iPhone', 'My iPhone'), []);
  assert.deepEqual(offers('utilise', ['utilise', 'use'], 'We utilise it'), [['use']]);
  assert.deepEqual(offers('utilise', ['use', 'Use'], 'Utilise it'), [['Use']]);
});

test('in German, a replacement copies capitals only at the start of a sentence and from text in capitals', () => {
  const fix = (text) => offers('laktose intolerant', 'laktoseintolerant', text, 'de');
  assert.deepEqual(fix('Ich bin Laktose intolerant.'), [['laktoseintolerant']]);
  assert.deepEqual(fix('Ja. „Laktose intolerant“ heißt das.'), [['Laktoseintolerant']]);
  assert.deepEqual(fix('Ich bin LAKTOSE INTOLERANT.'), [['LAKTOSEINTOLERANT']]);
  assert.deepEqual(offers('letztes endes', 'letzten Endes', 'Letztes Endes geht es.', 'de'), [['Letzten Endes']]);
  assert.deepEqual(offers('a', 'eins', 'Teil A fehlt.', 'de'), [['eins']]);
});

test('a deleted word needs a word right after it, or one right before it and no comma, semicolon or colon', () => {
  const drop = (text) => offers('basically', '', text);
  for (const text of ['Basically we go.', 'We basically go.', 'It works basically.', 'It works basically', 'It works, basically we know.', 'See <seg/> basically.', 'Basically <seg/>.']) assert.deepEqual(drop(text), [['']], text);
  for (const text of ['Basically, we go.', 'It works, basically.', 'It works (basically).', 'Basically', 'We basically, go.', 'It is basically; go.', 'He says basically: go.', '“Basically”']) assert.deepEqual(drop(text), [[]], text);
  // The other replacements stay.
  assert.deepEqual(offers('currently', ['', 'now'], 'Currently, we go.'), [['Now']]);
});

test('a deletion is offered only for an adverb that no sentence needs, otherwise the finding is advice', () => {
  for (const [phrase, text] of [
    ['it is', 'It is late.'], ['there are', 'There are two ways.'], ['there is', 'We know there is one.'], ['type', 'We type it here.'], ['procure', 'We procure tools.'],
    ['is responsible for', 'She is responsible for tests.'], ['appropriate', 'It is appropriate to go.'], ['be advised', 'Please be advised that we go.'],
    ['take action to', 'It can take action to court.'], ['addressees are requested', 'All addressees are requested to go.'], ['the use of', 'The use of tools is free.'],
    ['in terms of', 'It is cheap in terms of cost.'], ['in the process of', 'We are in the process of change.'], ['the month of', 'We know the month of it.'],
    ['put simply', 'It was put simply here.'], ['aforementioned', 'The aforementioned is true.'], ['overall', 'His overall is blue.'], ['on the other hand', 'Put it on the other hand.'],
  ]) assert.deepEqual(offers(phrase, '', text), [[]], text);
  // The other replacements stay.
  assert.deepEqual(offers('in terms of', ['', 'for'], 'It is cheap in terms of cost.'), [['for']]);
  for (const [word, text] of [['very', 'It is very good.'], ['currently', 'We currently go.'], ['literally', 'It literally works.'], ['inter alia', 'It has inter alia two ways.']]) assert.deepEqual(offers(word, '', text), [['']], text);
});

test('an adverb stays if a word beside it needs it', () => {
  for (const [word, text] of [
    ['literally', 'They mean it literally and figuratively.'], ['literally', 'Take it as literally as you can.'], ['literally', 'It works literally & well.'], ['very', 'The city is very much alive.'],
    ['literally', 'He takes it literally enough.'], ['currently', 'It was here formerly and currently.'], ['literally', 'We take it too literally.'], ['literally', 'We take it more literally now.'],
    ['very', 'It is not very hot.'], ['very', "It isn't very hot."], ['very', 'It is very, very good.'],
  ]) assert.deepEqual(offers(word, '', text).at(-1), [], text);
  for (const [word, text] of [['very', 'A good and very old tool, very cheap.'], ['currently', 'It works, and currently we know.']]) assert.deepEqual(offers(word, '', text).at(-1), [''], text);
});

test('a finding without a safe replacement is advice', () => {
  const [[found]] = createEngine({ rules: [{ id: 'x', group: 'wordy', pattern: ['basically'], fix: [''] }], groups, language: 'en' }).lines(['Basically, we go.']);
  assert.deepEqual([found.message, found.replacements], ['Consider the sentence without "Basically".', []]);
  const advice = (text, rule) => createEngine({ rules: [{ id: 'x', group: 'wordy', ...rule }], groups, language: 'en' }).lines([text])[0].map((m) => [m.message, m.replacements]);
  const unsafe = [['Consider "choice" instead of "option".', []]];
  assert.deepEqual(advice('We have an option.', { pattern: ['option'], fix: ['choice'] }), unsafe);
  assert.deepEqual(advice('We have an option.', { line: 'option', fix: ['choice'] }), unsafe);
  assert.deepEqual(advice('We have an option.', { pattern: ['option'], fix: ['choice', 'item'] }), [['Use "item" instead of "option".', [{ value: 'item' }]]]);
});

test('"a" and "an" before the match must still fit, otherwise the replacement is left out', () => {
  assert.deepEqual(offers('approximate', 'rough', 'an approximate value'), [[]]);
  assert.deepEqual(offers('approximate', ['rough', 'estimated'], 'An approximate value'), [['estimated']]);
  assert.deepEqual(offers('component', 'element', 'a component of it'), [[]]);
  assert.deepEqual(offers('beneficial', 'useful', 'a beneficial tool'), [['useful']]);
  assert.deepEqual(offers('advantageous', 'useful', 'An advantageous tool'), [[]]);
  assert.deepEqual(offers('additional', 'extra', 'an additional tool'), [['extra']]);
  assert.deepEqual(offers('delay', 'hour', 'a delay'), [[]]);
  assert.deepEqual(offers('approximate', 'rough', 'an “approximate” value'), [[]]);
  // Only the article counts, and only in English.
  assert.deepEqual(offers('approximate', 'rough', 'than approximate values'), [['rough']]);
  assert.deepEqual(offers('art', 'form', 'an art', 'de'), [['form']]);
});

test('after "a" or "an", a deletion counts the sound of the next word, and an unknown word is not safe', () => {
  assert.deepEqual(offers('extremely', '', 'an extremely good tool'), [[]]);
  assert.deepEqual(offers('extremely', '', 'an extremely odd tool'), [['']]);
  assert.deepEqual(offers('very', '', 'a very good tool'), [['']]);
  assert.deepEqual(offers('very', '', 'a very 8-bit tool, a very 18 tool, a very 5-bit tool'), [[], [], ['']]);
  assert.deepEqual(offers('very', '', 'a very <seg/>'), [[]]);
  assert.deepEqual(offers('very', '', 'It is a very.'), [[]]);
});

test('a match that ends inside a contraction gives no replacement', () => {
  assert.deepEqual(offers('there is', '', "There isn't any, there isn’t."), [[], []]);
  assert.deepEqual(offers('interface', 'meet', "The interface's colour"), [[]]);
  assert.deepEqual(offers('interface', 'meet', "The 'interface' colour"), [['meet']]);
});

test('a word inside an address or a path gives no finding, and the prose beside it still does', () => {
  const words = 'src/interface.js interface.js ./interface ~/interface /interface src/old/interface.d.ts C:\\my\\interface.txt .interface example.com/a,interface?interface=1#interface '
    + 'https://interface.example/a_(interface)/l\'interface interface@example.com my.interface+interface@example.com @interface/interface src/old/interface';
  for (const place of words.split(' ')) {
    for (const text of [`${place} here`, `Open (${place}), "${place}": ${place}.`, `[it](${place})`]) assert.deepEqual(offers('interface', 'meet', text), [], text);
    assert.deepEqual(offers('interface', 'meet', `The interface of ${place}. Interface`), [['meet'], ['Meet']], place);
  }
});

test('a single slash, an abbreviation, an ellipsis or a number makes no address', () => {
  assert.equal(offers('and / or', '', 'this and/or that').length, 1);
  assert.deepEqual(offers('e . g .', 'for example', 'Fruit, e.g. apples'), [['for example']]);
  for (const text of ['wait...interface', 'interface: 3.5', 'interface.', 'interface/', 'interface, 24.12.2026']) assert.equal(offers('interface', 'meet', text).length, 1, text);
});

test('a pattern can still name a whole address, such as a product', () => {
  assert.deepEqual(offers('node.js', 'Node.js', 'We use node.js, not src/node.js.'), [['Node.js']]);
});

test('a word beside a slash can be part of a short path, so its finding is advice', () => {
  for (const text of ['Open src/interface now', 'Open interface/src now']) assert.deepEqual(offers('interface', 'meet', text), [[]], text);
  assert.deepEqual(offers('interface', 'meet', 'We / interface / now'), [['meet']]);
});

test('beside a deleted word, an address counts as a link', () => {
  assert.deepEqual(offers('basically', '', 'Basically /usr/bin.'), [['']]);
  assert.deepEqual(offers('very', '', 'a very example.com'), [[]]);
});

/** The IDs of the findings in one line. Each rule is [id, pattern, fix?]. */
const kept = (rules, text) => createEngine({ rules: rules.map(([id, pattern, fix]) => ({ id, group: 'wordy', pattern: pattern.split(' '), ...(fix !== undefined && { fix: [fix] }) })), groups, language: 'en' })
  .lines([text])[0].map((m) => m.rule.id);

test('overlapping findings: a fix wins over longer advice, then the longer one, then the earlier one, then the first rule', () => {
  assert.deepEqual(kept([['long', 'we utilize it now'], ['fix', 'utilize', 'use']], 'Here we utilize it now.'), ['fix']);
  assert.deepEqual(kept([['short', 'order to', 'to'], ['long', 'in order to', 'to']], 'Go in order to win.'), ['long']);
  assert.deepEqual(kept([['late', 'bb cc'], ['early', 'aa bb']], 'aa bb cc'), ['early']);
  assert.deepEqual(kept([['first', 'aa bb'], ['second', 'aa bb']], 'aa bb'), ['first']);
  assert.deepEqual(kept([['second', 'aa bb'], ['first', 'aa bb']], 'aa bb'), ['second']);
});

test('a finding whose replacement is not safe counts as advice in an overlap', () => {
  assert.deepEqual(kept([['unsafe', 'then basically', ''], ['fix', 'then', 'so']], '(then basically)'), ['fix']);
});

test('in a chain of three overlaps, the first and the last stay, in the order of the line', () => {
  const chain = [['b', 'bb cc dd'], ['a', 'aa bb', 'x'], ['c', 'dd ee ff gg']];
  assert.deepEqual(kept(chain, 'aa bb cc dd ee ff gg'), ['a', 'c']);
  assert.deepEqual(kept([['late', 'cc', 'x'], ['early', 'aa']], 'aa bb cc'), ['early', 'late']);
});

const CODE = [
  { id: 'any.pair', group: 'pairs', code: 'unmatchedPair', scope: 'line', message: 'No partner.' },
  { id: 'any.commas', group: 'length', code: 'commaCount', scope: 'line', message: 'Many commas.' },
  { id: 'any.empty', group: 'sections', code: 'emptySection', scope: 'note', message: 'Empty.' },
];
const codeEngine = (more = [], onFail) => createEngine({ rules: [...more, ...CODE], groups: { ...groups, pairs: 'Pairs', length: 'Length', sections: 'Sections' }, language: 'en', onFail });

test('a code rule gives a match with its own message, and a mark for a whole sentence says so', () => {
  assert.deepEqual(codeEngine().lines(['Go (now.', 'a, b, c, d, e, f']), [
    [{ offset: 3, length: 1, message: 'No partner.', replacements: [], rule: { id: 'any.pair', category: { id: 'pairs', name: 'Pairs' } } }],
    [{ offset: 0, length: 1, message: 'Many commas.', shortMessage: 'whole', replacements: [], rule: { id: 'any.commas', category: { id: 'length', name: 'Length' } } }],
  ]);
});

test('a finding of a code rule is never removed as an overlap, and removes none', () => {
  const words = [{ id: 'en.fix', group: 'wordy', pattern: ['(', 'utilize'], fix: ['(use'] }, { id: 'en.late', group: 'wordy', pattern: ['late'] }];
  assert.deepEqual(codeEngine(words).lines(['late (utilize, a, b, c, d, e late'])[0].map((m) => m.rule.id), ['en.late', 'any.commas', 'en.fix', 'any.pair', 'en.late']);
});

test('the rules for the whole note run only in note(), and the others only in lines()', () => {
  const line = (id, type, text) => ({ id, type, level: type === 'heading' ? 1 : 0, depth: 0, text, bold: [] });
  const engine = codeEngine();
  assert.deepEqual(engine.note([line('a', 'heading', 'Plan (now'), line('b', 'heading', 'End'), line('c', 'text', 'x')]), [{ id: 'a', matches: [
    { offset: 0, length: 4, message: 'Empty.', shortMessage: 'whole', replacements: [], rule: { id: 'any.empty', category: { id: 'sections', name: 'Sections' } } },
  ] }]);
  assert.deepEqual(engine.note([]), []);
  assert.deepEqual(engine.lines(['Plan']), [[]]);
});

test('a code rule that throws is reported once, and the others still run', () => {
  const failed = [];
  const broken = ['line', 'note'].map((scope) => ({ id: `any.${scope}`, group: 'pairs', code: 'unknown', scope, message: 'm' }));
  const engine = codeEngine(broken, (id) => failed.push(id));
  assert.equal(engine.lines(['Go (now.', 'And (then.']).flat().length, 2);
  for (let i = 0; i < 2; i++) assert.equal(engine.note([{ id: 'a', type: 'heading', level: 1, depth: 0, text: 'Plan', bold: [] }]).length, 1);
  assert.deepEqual(failed, ['any.line', 'any.note']);
});

test('a code rule can give each problem its own message', () => {
  const marks = { id: 'en.sentence-marks', group: 'length', code: 'sentenceMarks', scope: 'line', message: 'General.' };
  const messages = createEngine({ rules: [marks, CODE[1]], groups: { length: 'Length' }, language: 'en' }).lines(['the cat, a, b, c, d, e .'])[0].map((m) => m.message);
  assert.equal(new Set(messages).size, 3);
  assert.ok(messages.includes(CODE[1].message) && !messages.includes('General.'));
});

test('a limit of the user replaces the first value, and the other limits keep theirs', () => {
  const count = (limits, language) => createEngine({ rules: [CODE[1]], groups: { length: 'Length' }, language, limits }).lines(['a, b, c, d'])[0].length;
  assert.deepEqual([count(undefined, 'en'), count({ commasEn: 2 }, 'en'), count({ commasEn: 3 }, 'en'), count({ commasEn: 2 }, 'de'), count({ commasEn: 2 }, null)], [0, 1, 0, 0, 0]);
});

/** The findings of own patterns in one line: the marked text and the replacements of each. */
const own = (patterns, text, language = 'en', more = {}) => createEngine({
  rules: [], groups: { ...groups, own: 'My patterns' }, language, ...more,
  own: [].concat(patterns).map((o, i) => ({ id: `own.${i}`, regex: false, fix: '', message: '', language: 'any', off: false, ...o })),
}).lines([text])[0].map((m) => [text.slice(m.offset, m.offset + m.length), m.replacements.map((r) => r.value)]);

test('an own phrase fits in any case, and its replacement copies the letters of the match', () => {
  assert.deepEqual(own({ text: 'Touch base', fix: ' talk ' }, 'Touch base soon, and touch  base later.'), [['Touch base', ['Talk']], ['touch  base', ['talk']]]);
  assert.deepEqual(own({ text: "don't", fix: 'do not' }, 'We don’t go.'), [['don’t', ['do not']]]);
  // Outside English, a contraction is three words.
  assert.deepEqual(own({ text: "geht's" }, "Wie geht's?", 'de'), [["geht's", []]]);
});

test('* in an own phrase stands for letters and digits inside a word, also umlauts', () => {
  assert.deepEqual(own({ text: 'grün*' }, 'die grünsten Bäume, grün, begrünt, grün-weiß', 'de').map(([t]) => t), ['grünsten', 'grün']);
  assert.deepEqual(own({ text: '*bar*keit', fix: 'x' }, 'die Dankbarkeit', 'de'), [['Dankbarkeit', ['x']]]);
  assert.deepEqual(own({ text: '*schön* tag*' }, 'Die WUNDERSCHÖNEN Tage sind da.', 'de'), [['WUNDERSCHÖNEN Tage', []]]);
  assert.deepEqual(own({ text: 'a*b**c' }, 'abc aXbYc axc ab-c').map(([t]) => t), ['abc', 'aXbYc']);
  // It fits no link and no address.
  assert.deepEqual(own({ text: 'interface*' }, 'See src/interface.js, interface.js and interfaces.'), [['interfaces', []]]);
});

test('an own phrase with many * does not hang', () => {
  const start = performance.now();
  own({ text: `${'a*'.repeat(30)}b` }, 'a'.repeat(5000));
  assert.ok(performance.now() - start < 500);
});

test('an own expression runs over the line, in any case, and knows umlauts', () => {
  const find = (text, line, language) => own({ regex: true, text }, line, language).map(([t]) => t);
  assert.deepEqual(find('\\büber\\b', 'Über die Brücke, darüber', 'de'), ['Über']);
  assert.deepEqual(find('a b', 'a  b a b'), ['a b']);
  assert.deepEqual(find('x*', 'no match'), []);
});

test('the replacement of an own expression stays as typed, with the bracket groups of the match', () => {
  const fix = (text, value, line) => own({ regex: true, text, fix: value }, line).map(([, values]) => values);
  assert.deepEqual(fix('touch base', 'talk', 'Touch base soon'), [['talk']]);
  assert.deepEqual(fix('(?<=foo )(b)ar', '$1ee', 'foo bar'), [['bee']]);
  assert.deepEqual(fix('(x)?bar', '$1car', 'bar'), [['car']]);
  assert.deepEqual(fix('(b)ar', '$1$2$$', 'bar'), [['b$2$$']]);
  assert.deepEqual(fix(' {2,}', ' ', 'an  apple'), [[' ']]);
});

test('an own pattern without a replacement, or with one that changes or leaves nothing, gives advice', () => {
  for (const o of [{ text: 'bar', fix: '' }, { text: 'bar', fix: ' ' }, { text: 'bar', fix: 'bar' }, { regex: true, text: '(x)?bar', fix: '$1' }, { regex: true, text: 'bar', fix: ' ' }, { regex: true, text: 'bar', fix: 'bar' }]) {
    assert.deepEqual(own(o, 'a bar here'), [['bar', []]], JSON.stringify(o));
  }
});

test('an own expression finds nothing in an address, a path or a link, also not a part of one', () => {
  const find = (text, line) => own({ regex: true, text, fix: 'x' }, line);
  assert.deepEqual(find('interface', 'See src/interface.js, interface.js, <seg/> and a new interface.'), [['interface', ['x']]]);
  assert.deepEqual(find('seg', 'see <seg/> and seg'), [['seg', ['x']]]);
  assert.deepEqual(find('see.*now', 'see a.js now'), []);
  assert.deepEqual(find('example', "example.com's example"), [['example', ['x']]]);
});

test('an own pattern offers no replacement that would damage the text', () => {
  for (const regex of [false, true]) {
    assert.deepEqual(own({ regex, text: 'idea', fix: 'plan' }, 'an idea, the idea'), [['idea', []], ['idea', ['plan']]]);
    // It can be a path.
    assert.deepEqual(own({ regex, text: 'interface', fix: 'x' }, 'src/interface'), [['interface', []]]);
    assert.deepEqual(own({ regex, text: 'there is', fix: 'we have' }, "there isn't"), [['there is', []]]);
  }
  // A part of a word is judged with its whole word.
  assert.deepEqual(own({ regex: true, text: 'ize', fix: 'ise' }, 'an organize'), [['ize', ['ise']]]);
  assert.deepEqual(own({ regex: true, text: 'terface', fix: 'x' }, 'src/interface'), [['terface', []]]);
});

test('an own pattern runs in its language, and "any" also in a note without one', () => {
  const patterns = ['any', 'en', 'de'].map((language) => ({ text: language, language }));
  for (const [language, expected] of [['en', ['any', 'en']], ['de', ['any', 'de']], [null, ['any']]]) assert.deepEqual(own(patterns, 'any en de', language).map(([t]) => t), expected);
  assert.deepEqual(own([{ text: 'any', off: true }, { text: 'any', regex: true, off: true }], 'any'), []);
});

test('an own pattern wins over each word pattern on the same words, and removes no finding of a code rule', () => {
  const rules = [{ id: 'en.long', group: 'wordy', pattern: ['in', 'order', 'to'], fix: ['to'] }];
  assert.deepEqual(own({ text: 'order' }, 'in order to', 'en', { rules }), [['order', []]]);
  assert.deepEqual(own({ regex: true, text: 'rde' }, 'in order to', 'en', { rules }), [['rde', []]]);
  assert.deepEqual(own([{ text: 'order' }, { regex: true, text: 'order to' }], 'in order to', 'en', { rules }), [['order to', []]]);
  assert.equal(own({ text: 'now' }, '(now', 'en', { rules: [CODE[0]] }).length, 2);
});

test('an own pattern has its own message, or the standard one, and the group "My patterns"', () => {
  const lines = (o) => createEngine({ rules: [], groups: { own: 'My patterns' }, language: 'en', own: [{ id: 'own.1', text: 'bar', fix: 'car', message: '', language: 'any', off: false, ...o }] }).lines(['a bar'])[0];
  for (const regex of [false, true]) {
    assert.deepEqual(lines({ regex }), [{ offset: 2, length: 3, message: 'Use "car" instead of "bar".', replacements: [{ value: 'car' }], shortMessage: 'first', rule: { id: 'own.1', category: { id: 'own', name: 'My patterns' } } }]);
    assert.equal(lines({ regex, fix: '' })[0].message, 'My patterns: consider another word for "bar".');
    assert.equal(lines({ regex, fix: 'art' })[0].message, 'Consider "art" instead of "bar".');
    assert.equal(lines({ regex, message: 'No bars.' })[0].message, 'No bars.');
  }
});

test('the engine names each own expression before and after its run over a batch, but no phrase', () => {
  const calls = [];
  const item = (id, regex, text) => ({ id, regex, text, fix: '', message: '', language: 'any', off: false });
  const engine = createEngine({ rules: [], groups: {}, language: 'en', onRun: (id) => calls.push(id), own: [item('own.1', true, 'a'), item('own.2', false, 'a'), item('own.3', true, 'b')] });
  assert.equal(engine.lines(['a b', 'a']).flat().length, 3);
  assert.deepEqual(calls.splice(0), ['own.1', null, 'own.3', null]);
  engine.lines([]);
  assert.deepEqual(calls, []);
});

test('an own pattern that cannot be used is reported once, and the others work', () => {
  const failed = [];
  assert.deepEqual(own([{ regex: true, text: '(abc' }, { text: '*' }, { regex: true, text: 'abc' }], 'abc', 'en', { onFail: (id) => failed.push(id) }), [['abc', []]]);
  assert.deepEqual(failed, ['own.0', 'own.1']);
});

// The fields that LanguageTool needs.
const hits = (rule, text, language = 'en') => createEngine({ rules: [{ id: 'x', group: 'wordy', ...rule }], groups, language, onFail: (id) => { throw new Error(id); } })
  .lines([text])[0].map((m) => text.slice(m.offset, m.offset + m.length));

test('"min" and "max": a position can be absent or occur several times, and the longest form wins', () => {
  const big = (more) => ({ pattern: ['a', { word: ['big'], ...more }, 'house'] });
  assert.deepEqual(hits(big({ min: 0 }), 'A house, a big house, a big big house.'), ['A house', 'a big house']);
  assert.deepEqual(hits(big({ max: 2 }), 'A house, a big house, a big big house.'), ['a big house', 'a big big house']);
  assert.deepEqual(hits(big({ min: 2 }), 'A big house, a big big house.'), ['a big big house']);
  assert.deepEqual(hits(big({ max: -1 }), 'A big big big big house.'), ['A big big big big house']);
  assert.deepEqual(hits({ pattern: ['a', { min: 0 }, 'a'] }, 'a a a'), ['a a a']);
  assert.deepEqual(hits({ pattern: [{ word: ['big'], max: 2 }] }, 'big big big'), ['big big', 'big'], 'it continues after the end of a match');
});

test('"gap": other words may follow, and "after" is what they and the next position must not be', () => {
  const far = (more) => ({ pattern: [{ word: ['not'], ...more }, 'only'] });
  assert.deepEqual(hits(far({ gap: 1 }), 'Not only. Not so only. Not so very only.'), ['Not only', 'Not so only']);
  assert.deepEqual(hits(far({ gap: -1 }), 'Not <seg/> so very only. Not. Only.'), ['Not <seg/> so very only']);
  assert.deepEqual(hits(far({ gap: -1, after: ['but'] }), 'Not so only. Not but only.'), ['Not so only']);
  assert.deepEqual(hits({ pattern: [{ word: ['so'], after: ['far'] }] }, 'So far. So good.'), ['So']);
  assert.deepEqual(hits({ pattern: [{ word: ['so'], min: 0, gap: 3, after: ['x'] }, 'far'] }, 'x y far'), ['far'], 'neither holds for an absent position');
});

test('a gap without a limit does not hang on a line of the longest size', () => {
  const gap = (word) => ({ word: [word], gap: -1 });
  const start = performance.now();
  assert.deepEqual(hits({ pattern: [gap('a'), gap('b'), gap('a'), 'c'], not: [[gap('b'), gap('a'), 'd']] }, 'a b '.repeat(1250)), []);
  assert.ok(performance.now() - start < 500);
});

test('"but", "before" and "space": what the word, the one before it and the space before it must not be', () => {
  assert.deepEqual(hits({ pattern: ['the', { but: ['cat', { is: ['Dog'] }] }] }, 'The cat, the dog, the Dog.'), ['the dog']);
  assert.deepEqual(hits({ pattern: [{ word: [{ re: 'c.*' }], but: [{ re: 'ca.*' }] }] }, 'cat cot'), ['cot']);
  assert.deepEqual(hits({ pattern: [{ word: ['very'], before: ['not'] }] }, 'Very good, not very good.'), ['Very']);
  assert.deepEqual(hits({ pattern: [{ word: ['very'], before: [{ at: 'start' }] }] }, 'Very, very good.'), ['very']);
  assert.deepEqual(hits({ pattern: ['a', { word: [','], space: true }] }, 'a, a ,'), ['a ,']);
  assert.deepEqual(hits({ pattern: ['a', { word: [','], space: false }] }, 'a, a ,'), ['a,']);
});

test('the end of a sentence is a test for its last word, and a position without words fits no link and no end', () => {
  const end = { at: 'end' };
  assert.deepEqual(hits({ pattern: ['though', { word: [end] }] }, 'Though it is so though. Yes though'), ['though.']);
  assert.deepEqual(hits({ pattern: [{ word: ['though'], but: [end] }] }, 'though it is though'), ['though']);
  assert.deepEqual(hits({ pattern: ['so', {}] }, 'so <seg/> so'), []);
  assert.deepEqual(hits({ pattern: [{ word: [{ at: 'start' }] }, { but: ['the'] }] }, 'The end. An end.'), ['An']);
});

test('"mark" is the part that is marked and replaced, and an absent position has no text', () => {
  const rule = { pattern: [{ word: ['a'], min: 0 }, { word: ['big'], max: 2 }, 'house'], mark: [2, 2] };
  assert.deepEqual(hits(rule, 'A big big house'), ['big big']);
  const [match] = createEngine({ rules: [{ id: 'x', group: 'wordy', ...rule, message: ['Use "', { n: 1 }, '" and "', { n: 2 }, '".'], fix: [['very ', { n: 2 }]] }], groups, language: 'en' }).lines(['Yes, big big house'])[0];
  assert.deepEqual([match.offset, match.length, match.message, match.replacements], [5, 7, 'Use "" and "big big".', [{ value: 'very big big' }]]);
  const text = (fix) => createEngine({ rules: [{ id: 'x', group: 'wordy', pattern: ['a', { word: ['very'], min: 0 }, 'dog'], fix: [fix] }], groups, language: 'en' }).lines(['We see a dog'])[0][0].replacements[0].value;
  assert.deepEqual([['one ', { n: 2 }, ' cat'], [{ n: 2 }, ' cat'], ['cat ', { n: 2 }]].map(text), ['one cat', 'cat', 'cat'], 'an absent word takes a space with it');
  assert.deepEqual(hits({ pattern: ['a', { word: ['big'], min: 0 }], mark: [2, 2] }, 'a house'), [], 'nothing to mark');
});

test('a rule whose words are all optional or unlisted runs on each sentence', () => {
  assert.deepEqual(hits({ pattern: [{ but: ['a'] }, { word: ['x'], min: 0 }] }, 'a b. A c.'), ['b', '.', 'c', '.']);
  assert.deepEqual(hits({ pattern: [{ word: ['„'], gap: -1 }, { word: [{ re: '.*' }], but: ['b'] }, '“'] }, '„a b c“'), ['„a b c“']);
});

test('a "line" rule can have replacements and a message with the bracket groups of the match', () => {
  const rule = { id: 'x', group: 'wordy', line: '(\\d+) ?%(\\w*)', fix: [[{ n: 1 }, ' percent']], message: ['Write "', { n: 1 }, ' percent".'] };
  const find = (text) => createEngine({ rules: [rule], groups, language: 'en' }).lines([text])[0].map((m) => [m.offset, m.length, m.message, m.replacements]);
  assert.deepEqual(find('It is 5 % now.'), [[6, 3, 'Write "5 percent".', [{ value: '5 percent' }]]]);
  assert.deepEqual(hits({ line: '5', fix: ['5'] }, 'a 5'), [], 'a replacement that changes nothing gives no finding');
  assert.deepEqual(createEngine({ rules: [{ ...rule, line: 'src', fix: ['source'], message: 'x' }], groups, language: 'en' }).lines(['src/interface'])[0].map((m) => m.replacements), [[]], 'not safe beside a slash');
});

test('the line rules find together what each one finds alone, also with a back reference or a group of the same name', () => {
  const built = (name) => JSON.parse(readFileSync(new URL(`../rules/built/${name}.json`, import.meta.url), 'utf8'));
  const examples = built('examples');
  const extra = [['(ha) \\1', 'ha ha'], ['(?<a>x)-\\k<a>', 'x-x'], ['(?<a>y)-(?<b>y)', 'y-y'], ['(ho) \\1', 'ho ho']].map(([line, text], i) => ({ id: `x${i}`, group: 'wordy', line, text }));
  const rules = [...built('de').filter((rule) => rule.line && rule.on), ...extra];
  const texts = [...new Set([...rules.flatMap(({ id }) => examples[id]?.bad ?? []).map(({ text }) => text), ...extra.map(({ text }) => text), 'Nichts zu sehen.'])];
  const of = (list) => createEngine({ rules: list, groups, language: 'de' }).lines(texts);
  const together = of(rules);
  assert.deepEqual(together.slice(-5).map((found) => found.map((m) => m.rule.id)), [['x0'], ['x1'], ['x2'], ['x3'], []]);
  // Two findings on the same words are one, so the rule alone can find more.
  const alone = new Map(rules.map((rule) => [rule.id, of([rule])]));
  for (const [i, found] of together.entries()) {
    for (const m of found) assert.ok(alone.get(m.rule.id)[i].some((other) => other.offset === m.offset && other.message === m.message), texts[i]);
    assert.equal(found.length > 0, [...alone.values()].some((lines) => lines[i].length > 0), texts[i]);
  }
});

test('a finding lets a bulk action take its first replacement, but not if another text of the rule did not fit', () => {
  const marks = (rule, text) => createEngine({ rules: [{ id: 'x', group: 'wordy', pattern: ['option'], fix: ['choice', 'idea'], ...rule }], groups, language: 'en' }).lines([text])[0].map((m) => [m.shortMessage, m.replacements.map((r) => r.value)]);
  assert.deepEqual(marks({ first: true }, 'The option is good.'), [['first', ['choice', 'idea']]]);
  assert.deepEqual(marks({ first: true }, 'We have an option.'), [[undefined, ['idea']]]);
  assert.deepEqual(marks({}, 'The option is good.'), [[undefined, ['choice', 'idea']]]);
  assert.deepEqual(marks({}, 'We have an option.'), [[undefined, ['idea']]]);
  assert.deepEqual(marks({ fix: ['choice'] }, 'The option is good.'), [['first', ['choice']]]);
  assert.deepEqual(marks({ fix: ['choice'] }, 'We have an option.'), [[undefined, []]]);
  // A deletion that does not fit is no other text, but a text beside a deletion is one. The check of names also takes texts away.
  assert.deepEqual(marks({ fix: ['', 'choice'] }, 'The option is good.'), [['first', ['choice']]]);
  assert.deepEqual(marks({ pattern: ['currently'], fix: ['', 'now'] }, 'It currently now works.'), [[undefined, ['']]]);
  assert.deepEqual(marks({ pattern: ['currently'], fix: ['', 'now'] }, 'It cUrrently works.'), [[undefined, ['']]]);
  const lineMarks = (fix, text) => createEngine({ rules: [{ id: 'x', group: 'wordy', line: 'option', fix }], groups, language: 'en' }).lines([text])[0].map((m) => m.shortMessage);
  assert.deepEqual([lineMarks(['choice'], 'The option is good.'), lineMarks(['choice', 'idea'], 'We have an option.')], [['first'], [undefined]]);
});

/** Each finding in a German line, with its text there. */
const inGerman = (options, text) => createEngine({ rules: [], groups, language: 'de', ...options }).lines([text])[0].map((m) => [text.slice(m.offset, m.offset + m.length), m.replacements.map((r) => r.value)]);

test('a rule finds a word with divided letters, and the finding has its place in the real text', () => {
  const text = 'Früher für die Bücher: über die Brücke, für die Grüße.'.normalize('NFD');
  const found = [['über'.normalize('NFD'), ['auf']], ['Grüße'.normalize('NFD'), ['Wünsche']]];
  assert.deepEqual(inGerman({ rules: [{ id: 'a', group: 'wordy', pattern: ['über'], fix: ['auf'] }, { id: 'b', group: 'wordy', line: 'Grüße', fix: ['Wünsche'] }] }, text), found);
  const own = [{ id: 'own.1', text: 'über', regex: false, fix: 'auf' }, { id: 'own.2', text: 'Grüße', regex: true, fix: 'Wünsche' }];
  assert.deepEqual(inGerman({ own: own.map((o) => ({ ...o, text: o.text.normalize('NFD'), message: '', language: 'any', off: false })) }, text), found);
  // A mark that no letter takes stays, and moves nothing.
  assert.deepEqual(inGerman({ rules: [{ id: 'a', group: 'wordy', pattern: ['über'], fix: ['auf'] }] }, 'x\u0304\u0301 ü\u0332 ❤\uFE0F über da'.normalize('NFD')), [found[0]]);
});

test('a rule finds a word with a non-breaking hyphen, and an expression of the user sees that hyphen', () => {
  const text = 'Eine E‑Mail und ein Add‑on.';
  assert.deepEqual(inGerman({ rules: [{ id: 'a', group: 'wordy', pattern: ['E-Mail'], fix: ['Nachricht'] }, { id: 'b', group: 'wordy', line: 'Add-on', fix: ['Zusatz'] }] }, text), [['E‑Mail', ['Nachricht']], ['Add‑on', ['Zusatz']]]);
  const own = (pattern, regex) => inGerman({ own: [{ id: 'own.1', text: pattern, regex, fix: '', message: '', language: 'any', off: false }] }, text).map(([found]) => found);
  assert.deepEqual([own('e‑mail', false), own('e-mail', false), own('l‑on|d‑on', true), own('d-on', true)], [['E‑Mail'], ['E‑Mail'], ['d‑on'], []]);
});

test('a rule for the whole note reads divided letters too, and marks the real place', () => {
  const engine = createEngine({ rules: [{ id: 'x', group: 'wordy', scope: 'note', code: 'manyBold', message: 'Bold.' }], groups, language: 'de' });
  const text = 'über Größe hinaus'.normalize('NFD');
  const [start, end] = [text.indexOf('G'), text.indexOf(' hinaus')];
  const lines = Array.from({ length: 8 }, (_, i) => ({ id: `l${i}`, type: 'text', level: 0, depth: 0, text, bold: [[start, end]] }));
  const found = engine.note(lines);
  assert.ok(found.length);
  for (const { matches } of found) for (const m of matches) assert.deepEqual([m.offset, m.offset + m.length], [start, end]);
  const verb = createEngine({ rules: [{ id: 'y', group: 'wordy', scope: 'note', code: 'insteadOfIs', message: 'Verb.' }], groups, language: 'de' });
  const has = 'Größe: verfügt über viel.'.normalize('NFD');
  assert.deepEqual(verb.note(['a', 'b'].map((id) => ({ id, type: 'text', level: 0, depth: 0, text: has, bold: [] }))).flatMap((l) => l.matches.map((m) => has.slice(m.offset, m.offset + m.length))), Array(2).fill('verfügt über'.normalize('NFD')));
});

test('a conjunction replaces an adverb only at the start of its clause', () => {
  const rules = [['alternatively', 'or'], ['consequently', 'so'], ['on the other hand', 'but'], ['in order that', 'so']].map(([words, fix], i) => ({ id: `r${i}`, group: 'wordy', pattern: words.split(' '), fix: [fix] }));
  const engine = createEngine({ rules, groups: {}, language: 'en' });
  const offers = (/** @type {string[]} */ texts) => engine.lines(texts).map((matches) => matches.map((m) => m.replacements.map((r) => r.value).join()));
  const right = ['Alternatively, use tea.', '"Consequently we left."', 'It was hot; consequently, we left.', 'It was hot, consequently we left.', 'It was hot and consequently we left.', 'On the other hand, it is cheap.', 'He waits in order that he can rest.'];
  assert.deepEqual(offers(right).map((o) => o.length === 1 && o[0].length > 0), right.map(() => true));
  const wrong = ['You can alternatively use tea.', 'It consequently failed.', 'It is, consequently, cheap.', 'Tea, on the other hand, is cheap.', 'It is cheap, on the other hand.', 'Use tea or alternatively coffee.', 'It is hot and on the other hand cheap.'];
  assert.deepEqual(offers(wrong), wrong.map(() => ['']));
});

test('no replacement repeats the word beside it', () => {
  const rules = [['additional', ['extra', 'more']], ['etc', ['and so on']], ['in order to', ['to']], ['github', ['GitHub']]].map(([words, fix], i) => ({ id: `r${i}`, group: 'wordy', pattern: words.split(' '), fix }));
  const engine = createEngine({ rules, groups: {}, language: 'en' });
  const offers = (/** @type {string} */ text) => engine.lines([text])[0].map((m) => m.replacements.map((r) => r.value));
  assert.deepEqual(offers('One or more additional weights.'), [['extra']]);
  assert.deepEqual(offers('We push, pop, etc on a list.'), [[]]);
  assert.deepEqual(offers('We need additional more or less.'), [['extra']]);
  assert.deepEqual(offers('We need additional, more or less.'), [['extra', 'more']], 'a comma stands between');
  // These words stood twice before.
  assert.deepEqual(offers('We met in order to to talk.'), [['to']]);
  assert.deepEqual(offers('See github github.'), [['GitHub'], ['GitHub']]);
});
