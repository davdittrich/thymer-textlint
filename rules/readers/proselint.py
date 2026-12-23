"""Prints the checks of proselint as JSON: [{"list", "kind", "items", "message", "case"}]. Standard input holds the files, as {"<path>": "<text>"}.

It parses the source with ast and never imports or runs it. An unknown form stops it.
kind: "texts", "expression" (one item), "pairs" ([text, replacement]), "consistency" ([one spelling, the other]) or "restricted".
"""

import ast
import calendar
import json
import posixpath
import sys

FILES = json.load(sys.stdin)

# The checks that the source writes as a function, and what this function builds from the constants of its file.
FUNCTIONS = {
    "_check_waxed": ("pairs", lambda n: [[f"{wax} {old}", f"{wax} {new}"] for old, new in n["MODIFIERS"] for wax in n["WAXES"]]),
    "_check_venery": ("pairs", lambda n: [[f"{generic} of {animal}", f"{term} of {animal}"] for animal, term in n["TERM_MAP"] for generic in n["GENERIC_TERMS"]]),
    "_check_uncomparables": ("texts", lambda n: [f"{much} {word}" for much in n["COMPARATORS"] for word in n["UNCOMPARABLES"] if [much, word] not in n["EXCEPTIONS"]]),
    "_check_fancy_uncomparables": ("texts", lambda n: [f"{much} {word}" for much in n["FANCY_COMPARATORS"] for word in n["UNCOMPARABLES"]]),
    "_check_greylist": ("texts", lambda n: [word for word, _ in n["GREYLISTED_TERMS"]]),
    "_check_but_paragraphs": ("expression", lambda n: [n["PATTERN"]]),
}
KINDS = {
    "Existence": "texts",
    "ExistenceSimple": "expression",
    "PreferredForms": "pairs",
    "PreferredFormsSimple": "pairs",
    "Consistency": "consistency",
    "ReverseExistence": "restricted",
}


def called(node):
    """The last name of a call, such as "format" in "x.y.format(z)"."""
    if not isinstance(node, ast.Call):
        return None
    return node.func.attr if isinstance(node.func, ast.Attribute) else getattr(node.func, "id", None)


def value(node, names, folder):
    """The value of an expression that this script knows. A dict becomes a list of pairs, because the source holds some keys twice."""
    read = lambda n: value(n, names, folder)
    match node:
        case ast.Constant(value=str() | int() as constant):
            return constant
        case ast.Name(id=name) if name in names:
            return names[name]
        case ast.Tuple(elts=items) | ast.List(elts=items):
            return [read(item) for item in items]
        case ast.Dict(keys=keys, values=values):
            return [[read(key), read(item)] for key, item in zip(keys, values)]
        case ast.BinOp(op=ast.Add(), left=left, right=right):
            return read(left) + read(right)
    match called(node):
        case "splitlines":  # (files(cliches) / "garner").read_text().splitlines()
            [name] = [n.right.value for n in ast.walk(node) if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Div)]
            return [line for line in FILES[posixpath.join(folder, name)].splitlines() if line]
        case "dict":  # dict(line.split(",", maxsplit=1) for line in lines)
            if called(node.args[0].elt) == "split":
                return [line.split(",", maxsplit=1) for line in read(node.args[0].generators[0].iter)]
        case "tuple" | "set" | "batched":  # the batches of one list are one list
            return read(node.args[0])
        case "format" if node.func.value.attr == "SAFE_JOIN":  # only the names of the months
            return f"(?:{'|'.join(calendar.month_name[1:])})"
        case "format":  # Padding: every reader of the result looks for whole words
            return read(node.args[0])
    raise SystemExit(f"unknown form in {folder}, line {node.lineno}: {ast.unparse(node)[:80]}")


def entry(call, names, folder):
    given = {keyword.arg: keyword.value for keyword in call.keywords}
    check, path = given["check_type"], value(given["path"], names, folder)
    if isinstance(check, ast.Name):
        kind, build = FUNCTIONS[check.id]
        items = build(names)
    else:
        kind = KINDS[called(check)]
        [first] = [k.value for k in check.keywords if k.arg in ("items", "pattern", "term_pairs", "allowed")]
        items = [path.split(".")[-1]] if kind == "restricted" else value(first, names, folder)
        items = items if isinstance(items, list) else [items]
    case = any(k.arg == "case_insensitive" and k.value.value is False for n in ast.walk(call) if isinstance(n, ast.Call) for k in n.keywords)
    return {"list": path, "kind": kind, "items": items, "message": value(given["message"], names, folder), **({"case": True} if case else {})}


checks = []
for path, text in FILES.items():
    if not path.endswith(".py"):
        continue
    folder, names = posixpath.dirname(path), {}
    for statement in ast.parse(text).body:
        if not isinstance(statement, ast.Assign) or statement.targets[0].id == "__register__":
            continue
        made = statement.value
        if called(made) == "Check":
            checks.append(entry(made, names, folder))
        elif called(made) == "tuple" and isinstance(made.args[0], ast.GeneratorExp) and called(made.args[0].elt) == "Check":
            # tuple(Check(...) for pattern in (...)), or one check for each batch of a list
            [loop] = made.args[0].generators
            batched = called(loop.iter) == "batched"
            for item in [value(loop.iter, names, folder)] if batched else value(loop.iter, names, folder):
                checks.append(entry(made.args[0].elt, {**names, loop.target.id: item}, folder))
        else:
            names[statement.targets[0].id] = value(made, names, folder)
print(json.dumps(checks, ensure_ascii=False))
