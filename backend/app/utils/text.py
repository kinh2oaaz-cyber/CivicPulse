import re

STOPWORDS = {
    "the","a","an","and","or","but","is","are","was","were","to","of","in","on","at","for","with","by",
    "this","that","it","as","be","has","have","had","from","near","there","very","into","after","before",
    "over","under","around","about","please","fix","issue","problem"
}


def tokenize(text: str) -> set[str]:
    words = re.findall(r"[a-zA-Z0-9]+", (text or "").lower())
    tokens = set()
    for w in words:
        if len(w) < 3 or w in STOPWORDS:
            continue
        # lightweight normalization (not ML): plural/suffix trimming
        for suf in ("ing", "ed", "es", "s"):
            if w.endswith(suf) and len(w) - len(suf) >= 3:
                w = w[: -len(suf)]
                break
        tokens.add(w)
    return tokens


def keyword_overlap_score(a: str, b: str) -> tuple[float, list[str]]:
    ta, tb = tokenize(a), tokenize(b)
    if not ta or not tb:
        return 0.0, []
    overlap = sorted(ta.intersection(tb))
    union = ta.union(tb)
    jaccard = len(overlap) / len(union) if union else 0.0
    # Scale to 0..40; reward some overlap clearly.
    score = min(40.0, round((jaccard * 60.0) + (min(len(overlap), 6) * 2.0), 2))
    return score, overlap
