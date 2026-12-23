// @ts-check
// The code rules for English. Each one gives the places of one problem, and rules/manual/en.json has its message.
import { SEGMENT_MARK } from 'thymer-languagetool/src/text.js';
import { beginning, firstWord, isLink, latin, prose, sentences } from '../words.js';
import { whole } from './any.js';

const TO_BE = new Set(['am', 'are', 'were', 'being', 'is', 'been', 'was', 'be']);
/** The irregular participles of passive-voice 0.1.0. The last four are from rousseau 2.0.4. */
const PARTICIPLES = new Set(`awoken been born beat become begun bent beset bet bid bidden bound bitten bled blown broken bred brought broadcast built burnt burst bought cast
caught chosen clung come cost crept cut dealt dug dived done drawn dreamt driven drunk eaten fallen fed felt fought found fit fled flung flown
forbidden forgotten foregone forgiven forsaken frozen gotten given gone ground grown hung heard hidden hit held hurt kept knelt knit known laid
led leapt learnt left lent let lain lighted lost made meant met misspelt mistaken mown overcome overdone overtaken overthrown paid pled proven
put quit read rid ridden rung risen run sawn said seen sought sold sent set sewn shaken shaven shorn shed shone shod shot shown shrunk shut sung
sunk sat slept slain slid slung slit smitten sown spoken sped spent spilt spun spit split spread sprung stood stolen stuck stung stunk stridden
struck strung striven sworn swept swollen swum swung taken taught torn told thought thrived thrown thrust trodden understood upheld upset woken
worn woven wed wept wound won withheld withstood wrung written beaten shaved undergone withdrawn`.split(/\s+/));
/** The exceptions of the files "PassiveVoice" of Red Hat and PlainLanguage. */
const NO_PASSIVE = new Set(`advanced aged allowed based blessed called closed committed concerned confused deceased dedicated deprecated designed detailed determined
disabled displayed embarrassed enabled excited expected experienced finished gone hundred imported included indeed installed interested
involved limited located married named needed opened pleased qualified related required retired satisfied scared supported supposed surprised
tested tired trusted worried`.split(/\s+/));
const participle = (/** @type {string | undefined} */ word) => Boolean(word && !NO_PASSIVE.has(word) && (PARTICIPLES.has(word) || /^[\p{L}\p{N}_]+ed$/u.test(word)));

/** A form of "to be" and a participle, perhaps with one adverb between them. @param {string} text @param {unknown} _ @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export function passive(text, _, language) {
  return sentences(text, language).flatMap(({ words }) => words.flatMap(({ key, start }, i) => {
    if (!TO_BE.has(key.toLowerCase())) return [];
    const [next, after] = [words[i + 1], words[i + 2]];
    const last = [next, ...!next?.address && /ly$/i.test(next?.key) ? [after] : []].find((w) => participle(w?.key.toLowerCase()));
    return last ? [{ offset: start, length: last.end - start }] : [];
  }));
}

/** A word as rousseau 2.0.4 counts it, so "well-read" is two. */
const COUNTED = /[^\s!"#$%&()*+,\-./:;<=>?@[\\\]^_`{|}~]+/g;

/** Sentences with many words and a high Automated Readability Index. A link or an address does not count. @param {string} text @param {import('../limits.js').Limits} limits @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export function readability(text, { readabilityWords, readabilityScore }, language) {
  return sentences(text, language).flatMap(({ start, words }) => {
    const read = prose(text.slice(start, words.at(-1)?.end)).join(' ');
    const count = read.match(COUNTED)?.length ?? 0;
    const score = 4.75 * (read.replace(/\s/g, '').length / count) + 0.5 * count - 21.43;
    return count > readabilityWords && score > readabilityScore ? whole(words.find((w) => w.text !== SEGMENT_MARK)) : [];
  });
}

/** About how many syllables a word has: its groups of vowels, without an "e", "es" or "ed" that nobody says. @param {string} word */
const syllables = (word) => Math.max(word.toLowerCase().replace(/(?<=[^aeiouyl])e$|(?<=[^aeiouylsxzcgh])es$|(?<=[^aeiouytd])ed$/, '').match(/[aeiouy]+/g)?.length ?? 0, 1);

/**
 * A rule for the first word of a note whose sentences are hard to read. A link or an address does not count.
 * @param {(perSentence: number, perWord: number, words: string[], sentences: number) => boolean} hard perWord: syllables
 */
const hardNote = (hard) => (/** @type {import('./any.js').NoteLine[]} */ lines) => {
  const read = beginning(lines).flatMap(({ id, text }) => sentences(text ?? '', 'en').map(({ words }) => ({ id, words: words.filter((w) => isWholeWord(w) && !isLink(w)) }))).filter(({ words }) => words.length);
  if (!read.length) return [];
  const words = read.flatMap((sentence) => sentence.words);
  const perWord = words.reduce((sum, w) => sum + syllables(w.text), 0) / words.length;
  return hard(words.length / read.length, perWord, words.map((w) => w.text), read.length) ? whole(words[0]).map((found) => ({ id: read[0].id, ...found })) : [];
};
/** The Flesch reading ease. @param {number} perSentence @param {number} perWord */
const ease = (perSentence, perWord) => 206.835 - 1.015 * perSentence - 84.6 * perWord;

/** The reading ease and the Flesch-Kincaid grade. */
export const readabilityNote = hardNote((perSentence, perWord) => ease(perSentence, perWord) < 70 || 0.39 * perSentence + 11.8 * perWord - 15.59 > 9);

/** The reading ease, the Coleman-Liau index and the Gunning fog, as text-readability 1.1.1 counts them. It counts a long word once, however often it stands in the text. */
export const readabilitySlopless = hardNote((perSentence, perWord, words, count) => ease(perSentence, perWord) < 61
  || (5.8 * words.join('').replace(/[^\p{L}\p{N}]/gu, '').length - 29.6 * count) / words.length - 15.8 > 12
  || 0.4 * (perSentence + 100 * new Set(words.map((w) => w.toLowerCase()).filter((w) => syllables(w) > 2)).size / words.length) > 12);

/** Two sentences without a space between them. A single capital can be an initial, but not "A" or "I". */
const JOINED = /(?<![\p{L}\p{N}_/.@:'’-])\p{L}[\p{L}'’-]*\p{Ll}[.!?]+["”’)]*(?:[AI]|\p{Lu}[\p{L}'’-]*\p{Ll})(?![\p{L}\p{N}_])/gu;
/** What can stand before the first word of a sentence. */
const OPENS = /^["“'‘([]$/;
/** Abbreviations with more than three letters. */
const SHORTENED = /^(?:approx|incl|resp|cont|dept|univ)$/;

/** The three sentence checks of rousseau. @param {string} text @param {unknown} _ @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export function sentenceMarks(text, _, language) {
  const lines = sentences(text, language);
  const addresses = lines.flatMap(({ words }) => words.filter((w) => w.address));
  // "Barney.The" looks like an address, but "src/Barney.The" holds more.
  const joined = [...text.matchAll(JOINED)].filter(({ 0: found, index }) => addresses.every((w) => w.end <= index || w.start >= index + found.length || w.text === found))
    .map(({ 0: found, index }) => ({ offset: index, length: found.length, message: 'There is no space before this sentence.' }));
  return [...joined, ...lines.flatMap(({ words }) => {
    const first = words.findIndex((w) => !OPENS.test(w.text));
    return words.flatMap((word, i) => {
      const [before, last, next] = [words[i - 2], words[i - 1], words[i + 1]];
      if (word.text === '.' && word.space && last && last.text !== '.' && (!next || (next.space && next.text !== '.'))) return [{ offset: last.start, length: word.end - last.start, message: 'Remove the space before the full stop.' }];
      // A sentence with a small letter does not start a sentence in words.js. After a short word with a dot, it can be an abbreviation.
      const starts = i === first || (word.space && last && (/^[!?]$/.test(last.text)
        || (last.text === '.' && !last.space && /^\p{Ll}{4,}$/u.test(before?.text ?? '') && !SHORTENED.test(before.text))));
      // Not a name such as "iPhone", and no sign of a list such as "a)".
      if (!starts || isLink(word) || !/^\p{Ll}[^\p{Lu}\p{N}]*$/u.test(word.text) || next?.text === ')' || (word.text.length === 1 && next?.text === '.')) return [];
      return [{ offset: word.start, length: word.text.length, message: 'This sentence starts with a small letter.' }];
    });
  })];
}

/** The hits of an expression outside of links, addresses and paths. @param {string} text @param {RegExp} re */
function outside(text, re) {
  const hits = [...text.matchAll(re)];
  const links = hits.length ? sentences(text, 'en').flatMap(({ words }) => words.filter(isLink)) : [];
  return hits.filter(({ 0: hit, index }) => links.every((w) => w.end <= index || w.start >= index + hit.length));
}

/** The hits of an expression in a note. @param {import('./any.js').NoteLine[]} lines @param {RegExp} re */
const hitsIn = (lines, re) => lines.flatMap(({ id, text }) => (text === null ? [] : outside(text, re).map(({ 0: hit, index }) => ({ id, hit, offset: index, length: hit.length }))));

/**
 * The hits of the rarer form of each pair, if the note has both. If both occur equally often, it is the first one, as in proselint.
 * @template {{ hit: string }} T @param {T[]} hits @param {[string, string][]} pairs @param {(hit: string) => string} form
 */
const rarer = (hits, pairs, form) => pairs.flatMap((pair) => {
  const [one, two] = pair.map((name) => hits.filter(({ hit }) => form(hit) === name));
  if (!one.length || !two.length) return [];
  return one.length <= two.length ? one.map((hit) => ({ ...hit, other: pair[1] })) : two.map((hit) => ({ ...hit, other: pair[0] }));
});

/** @param {string} words the pairs of proselint 0.16.0, each as "one/two" */
function spelling(words) {
  const pairs = /** @type {[string, string][]} */ (words.split(' ').map((pair) => pair.split('/')));
  const re = new RegExp(latin(`\\b(?:${pairs.flat().join('|')})\\b`), 'giu');
  return (/** @type {import('./any.js').NoteLine[]} */ lines) => rarer(hitsIn(lines, re), pairs, (hit) => hit.toLowerCase())
    .map(({ id, offset, length, other }) => ({ id, offset, length, message: `This note also has "${other}". Use one spelling.` }));
}
/** The pairs that LanguageTool also has in its coherency.txt. */
export const consistentSpellingLt = spelling('advisor/adviser analyse/analyze emphasise/emphasize finalise/finalize organise/organize recognise/recognize');
export const consistentSpelling = spelling('centre/center chocolatey/chocolaty colour/color focussed/focused labour/labor learnt/learned organised/organized organising/organizing');

/** One or two spaces after a sentence. @param {import('./any.js').NoteLine[]} lines */
export const consistentSpacing = (lines) => rarer(hitsIn(lines, /[.?!] {1,2}[\p{L}\p{N}_]/gu), [['1', '2']], (hit) => String(hit.length - 2)).map(({ id, offset, length }) => ({ id, offset, length }));

/** Straight and curly marks in one note. After a digit, a straight one stands for feet or inches. @param {import('./any.js').NoteLine[]} lines */
export const mixedQuotes = (lines) => /** @type {[RegExp, RegExp, [string, string]][]} */ ([[/(?<!\p{N})"/gu, /[“”]/gu, ['"', '“']], [/(?<!\p{N})'/gu, /[‘’]/gu, ["'", '’']]]).flatMap(([straight, curly, pair]) => {
  // Most notes have one form, and then nobody needs the places.
  if (![straight, curly].every((re) => lines.some(({ text }) => text !== null && text.search(re) >= 0))) return [];
  return rarer([...hitsIn(lines, straight), ...hitsIn(lines, curly).map((hit) => ({ ...hit, hit: pair[1] }))], [pair], (hit) => hit);
}).map(({ id, offset, length, other }) => ({ id, offset, length, message: `This note also has ${other} marks. Use one form.` }));

/** The first exclamation mark above 30 in a million characters. One in a note is always allowed. @param {import('./any.js').NoteLine[]} lines */
export function exclamationMarks(lines) {
  const size = lines.reduce((sum, { text }) => sum + (text?.length ?? 0), 0);
  const allowed = Math.max(Math.ceil(size * 30 / 1e6), 2) - 1;
  return hitsIn(lines.filter(({ text }) => text?.includes('!')), /(?<![\p{L}\p{N}_])[\p{L}\p{N}_]+!/gu).slice(allowed, allowed + 1).map(({ id, offset, length }) => ({ id, offset, length }));
}

/** Straight quotation marks around words. After a letter or a digit, the mark is the end of a quotation, or stands for inches. @param {string} text @returns {import('./any.js').Found[]} */
export function straightQuotes(text) {
  return [...text.matchAll(/(?<![\p{L}\p{N}])"([^"]*)"/gu)].filter(([, inside]) => /^[\p{L}\p{N}\p{M}_\s]+$/u.test(inside)).map(({ 0: { length }, index }) => ({ offset: index, length }));
}

/** @typedef {import('../words.js').Word[]} Words */
/** Not a sign. "n't" is a part of the word before it. @param {Words[number]} w */
const isWholeWord = (w) => /^[\p{L}\p{N}]/u.test(w.text) && w.key !== "n't";
/** The first word that is no link, if there are more words than the limit. A link is one word. @param {Words} words @param {number} most */
const tooLong = (words, most) => (words.filter((w) => isLink(w) || isWholeWord(w)).length > most ? whole(words.find((w) => isWholeWord(w) && !isLink(w))) : []);

/** A sentence with many words. @param {string} text @param {import('../limits.js').Limits} limits @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export const sentenceLength = (text, { sentenceWords }, language) => sentences(text, language).flatMap(({ words }) => tooLong(words, sentenceWords));

/** A paragraph with many words. A line of a note is one paragraph. @param {string} text @param {import('../limits.js').Limits} limits @param {import('../words.js').Language} language @returns {import('./any.js').Found[]} */
export const paragraphLength = (text, { paragraphWords }, language) => tooLong(sentences(text, language).flatMap(({ words }) => words), paragraphWords);

/** The exceptions of 3 to 5 capitals in the files "Acronyms" of Microsoft, Google and PlainLanguage, and "Definitions" of Red Hat. */
const KNOWN = new Set(`AAP ACPI ADR AIDC AIX ALPN AMQP API ARM ASAP ASCII ASP ATM AWQ AWS BIND BIOS BMC BMW BSL CDI CEO CIA CIDR CLI CNAME CPU CRI CSI CSS CSV CUDA CUPS CVE
DCGM DEBUG DHCP DNF DNS DOM DOS DPDK DPI DRL DSL DVD EIP ELB ERROR FAQ FBI FQDN FTP GAS GCC GCJ GDB GET GGUF GID GIF GIMP GNOME GNU GPL GPTQ GPU GRUB
GSAI GTK GUI GUID HTML HTTP HTTPS IAM IBM IDE IEEE III IOPS IOV ISO JAR JAXB JDBC JIB JMS JNLP JPA JPEG JSON JSX JTA JVM JWT KIE KVM LAN LDAP LDIF
LESS LGAI LLDB LLM LPAR LTS LUKS LVM MAC MBR MDS MLP MLX MQTT MUST NABSL NAT NET NFS NGINX NIC NLP NOT NOTE NTP NULL NVDA OADP OCI OEM OIDC OLM ORM
OSS OVN OVS PATH PDF PHP PID PIN PNG POSIX POST PPP PROM PTO PTP PVC PXE QEMU RADOS RAID RAM RAN RBAC RBD REPL REST RFC RGW RHEL RHOAS RHSSO ROM ROSA
RPM RSA SAML SAP SCC SCM SCSI SCSS SDK SEED SFTP SHA SMTP SOCKS SPEC SQL SRPM SSD SSH SSL SSO SSSD STM STS SVG SVN SWAT TBD TCP TIP TLS TODO TTL UDP
UEFI UID UNIX URI URL USA USB UTC UTF UUID VAR VDO VDSM VGA VII VIII VLAN VNC VPN WAN WCA WIPO XFS XII XML XSS YAML YUM YYYY ZIP ZTP`.split(/\s+/));

/** The first place of each acronym that no place in the note explains: "Two Words (TW)" or "TW (Two Words)". "VIII" is a number. @param {import('./any.js').NoteLine[]} lines */
export function acronyms(lines) {
  const known = new Set(KNOWN);
  for (const { text } of lines) for (const [, one, two] of text?.matchAll(/\p{Ll} \((\p{Lu}{3,5})\)|(?<![\p{L}\p{N}_])(\p{Lu}{3,5}) \(\p{Lu}?\p{Ll}/gu) ?? []) known.add(one ?? two);
  return hitsIn(lines, /(?<![\p{L}\p{N}_])[A-Z]{3,5}(?![\p{L}\p{N}_])/gu).filter(({ hit }) => !known.has(hit) && !/^[IVX]+$/.test(hit) && known.add(hit)).map(({ id, offset, length }) => ({ id, offset, length }));
}

/** @param {import('./any.js').NoteLine[]} lines */
const headings = (lines) => lines.filter(({ type }) => type === 'heading');

/** The exceptions of the files "Headings" of Microsoft, Google and Red Hat that have one capital, at the start. */
const NAMES = new Set(`Agroal Annobin Ansible Antora Asciidoctor Azure Bierner Bitbucket Bonjour Btrfs Bugzilla Camel Ceph Ciphertext Civetweb Classloader Cloudbursting
Cloudwashing Code Community Containerfile Containerfiles Cookiecutter Cosmos Ctrl Cygmon Datadog Dev Dex Docker Dockerfile Dockerfiles Dotnet Dyninst
Eclipse Electron Emmet Endevor Endian Esprima Exif Fabrice Failsafe Fernflower Flathub Flatpak Fluentd Flyway Fortran Funqy Git Gluster Gradle Graylog
Grayscale Hashicorp Helgrind Helm Hibernate Homebrew Infinispan Intelephense Istio Itanium Jakarta Jandex Java Jave Jira Jolokia Joyent Keycloak Kibana
Kind Knative Knowledgebase Kogito Kompose Kubernetes Kubespray Kylin Laravel Linux Liquibase Logstash Lombok Makefile Mandrel Marketplace Mattermost
Maven Microsoft Middleware Minikube Minishift Mirantis Mockito Nagios Narayana Neoverse Netty Newdoc Nginx Podman Productize Productized Prometheus
Pytorch Qt Quarkiverse Quarkus Quiltflower Qute Receptor Redis Redistributions Sakila Semeru Shadowman Spotify Studio Suchow System Tekton Telekom
Temurin Tensorflow Texinfo Toolset Traefik Uber Vale Valgrind Velero Visual Webview Webviews Wildfly Windows Woopra Wordpress Yana Yeoman Zowe`.split(/\s+/));
/** Those of several words, the longest first. */
const LONG_NAMES = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${`Red Hat Advanced Cluster Management for Kubernetes|Red Hat Advanced Cluster Management|Red Hat Enterprise Linux Lightspeed|
Red Hat Ansible Automation Platform|Red Hat OpenShift Cluster Manager|Proof Key for Code Exchange|Windows Subsystem for Linux|
Automation Services Catalog|Red Hat Ansible Lightspeed|Basic HTTP authentication|Cloud Credential Operator|Open Container Initiative|
Software Development Kits|Service Binding Operator|Software Development Kit|Certificate Authorities|Private Automation Hub|Automation Controller|
Basic authentication|Event-Driven Ansible|GitLab Code Quality|Red Hat Marketplace|Technology Preview|JBoss Log Manager|Flatpak Builder|Automation Mesh|
OpenID Connect|Podman Desktop|Ansible Galaxy|Automation Hub|Bouncy Castle|GitHub Action|JBoss Logging|Ruby on Rails|Ansible Tower|Window Maker|Red Hat`.replaceAll('\n', '')})(?![\\p{L}\\p{N}_])`, 'gu');

/** Headings such as "Write a Better Report": more than a fifth of the words have a capital that they do not need, and each long word has one. @param {import('./any.js').NoteLine[]} lines */
export const headingCapitals = (lines) => headings(lines).flatMap(({ id, text }) => {
  const words = prose(text ?? '').join(' ').replace(LONG_NAMES, (name) => name.replace(/\S+/g, 'X1')).replace(/^[^\p{L}]+/u, '').match(/:|[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
  // A word after a colon can have a capital, and "API", "GitHub" and "I" always have theirs.
  const later = words.filter((word, i) => i && word !== ':' && words[i - 1] !== ':' && /^\p{L}[\p{Ll}'’-]*$/u.test(word) && word !== 'I' && !NAMES.has(word));
  const extra = later.filter((word) => /^\p{Lu}/u.test(word));
  if (extra.length * 5 <= words.length || later.some((word) => word.length > 3 && !extra.includes(word))) return [];
  return whole(firstWord(text ?? '')).map((found) => ({ id, ...found }));
});

/** The sign at the end of a heading. @param {import('./any.js').NoteLine[]} lines */
export const headingEnd = (lines) => hitsIn(headings(lines), /(?<=[\p{L}\p{N}])[.!?:](?=\s*$)/gu).map(({ id, offset, length }) => ({ id, offset, length }));

/** The exceptions of "NoGerundsInTitles" of Red Hat. */
const NO_GERUND = `string spring ring bring thing swing ping cling fling sling sting wing wring king everything something nothing anything during existing underlying corresponding
remaining outstanding preceding overarching forthcoming longstanding following interesting competing overwhelming overlapping lingering missing leading pending`.replace(/\s/g, '|');

/** The checks of the words of a heading. @param {import('./any.js').NoteLine[]} lines */
export const headingWording = (lines) => /** @type {[RegExp, string][]} */ ([
  [/(?<![\p{L}\p{N}_])[A-Z]{2,4}(?![\p{L}\p{N}_])/gu, 'Avoid an acronym in a heading.'],
  [/(?<=:\s)\p{Ll}/gu, 'Consider a capital after the colon.'],
  [new RegExp(`^(?!(?:${NO_GERUND})(?![\\p{L}\\p{N}_]))[\\p{L}\\p{N}_]+ing(?![\\p{L}\\p{N}_])`, 'giu'), 'Consider the plain verb, such as "Install" for "Installing".'],
  [/^how to(?![\p{L}\p{N}_])/giu, 'Consider the action as the start of this heading.'],
  [/^(?:faqs?|frequently asked questions)(?![\p{L}\p{N}_])/giu, 'Consider each answer at the place where readers look for it.'],
]).flatMap(([re, message]) => hitsIn(headings(lines), re).map(({ id, offset, length }) => ({ id, offset, length, message })));
