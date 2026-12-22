#!/usr/bin/env bash
# PROTOTYPE, throwaway. Loads LanguageTool's rules and some Wikipedia text into a temporary folder, converts, tests, and deletes it.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); data=$(mktemp -d); trap 'rm -rf "$data"' EXIT
base=https://raw.githubusercontent.com/languagetool-org/languagetool/d094dda29d76a4e557c3f9c36bbcc9704eaedea0/languagetool-language-modules
text() { curl -sf --retry 3 -A thymer-textlint-trial "https://$1.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&format=json&titles=$2" | jq -r '.query.pages[].extract' > "$data/$1.$2.part"; }
all() { local bad=0 p; for p in "$@"; do wait "$p" || bad=1; done; return $bad; }   # a plain `wait` hides a failure
load() { curl -sfL "$base/$1/src/main/resources/org/languagetool/rules/$1/$2.xml" -o "$data/$1-$2.xml" && python3 -I "$here/convert.py" "$data/$1-$2.xml" "$data/$1-$2"; }
jobs=(); for l in de en; do for f in grammar style; do load $l $f & jobs+=($!); done; done
wiki() { local t l; for t in Berlin Goethe Klimawandel Eisenbahn Kaffee; do text de $t || return 1; done   # one after the other: Wikipedia refuses many at once
  for t in Berlin Coffee Climate_change Rail_transport William_Shakespeare; do text en $t || return 1; done
  for l in fr:Berlin es:Madrid nl:Berlijn it:Berlino pt:Lisboa sv:Berlin; do text ${l%:*} ${l#*:} || return 1; done; }
wiki & jobs+=($!)
all "${jobs[@]}"
cat "$data"/de.*.part > "$data/de.txt"; cat "$data"/en.*.part > "$data/en.txt"
for l in fr es nl it pt sv; do cat "$data/$l".*.part > "$data/$l.txt"; done
node "$here/check.mjs" "$data"   # alone, because it measures the speed
node "$here/language-check.mjs" "$data"
jobs=(); for f in de-grammar de-style en-grammar en-style; do node "$here/stress.mjs" "$data" $f & jobs+=($!); done; all "${jobs[@]}"
