# Ranking evaluation set

This file is the initial, human-reviewable evaluation set for the deterministic heuristic ranker. It is deliberately small and should grow as we observe real feed material.

Scores should reflect whether a working software engineer should spend time reading an article, not merely whether the article contains many technical keywords.

| Example                                                            | Expected category     | Relevance | Practical | Novelty | Depth | Impact | Review note                                          |
| ------------------------------------------------------------------ | --------------------- | --------: | --------: | ------: | ----: | -----: | ---------------------------------------------------- |
| Postmortem: reducing cross-region replication lag from 8s to 200ms | distributed-systems   |        90 |        85 |      90 |    90 |     85 | Concrete reliability outcome and operational lesson  |
| Step-by-step guide to rotating service credentials safely          | cybersecurity         |        90 |        95 |      65 |    75 |     80 | Strong actionable security guidance                  |
| A case study of modularising a large monolith                      | software-architecture |        90 |        85 |      85 |    80 |     75 | Useful architectural trade-offs from real experience |
| Company announces a new consumer laptop                            | software-architecture |         5 |         5 |      10 |     5 |     10 | Not an engineering article                           |
| Weekly links: five interesting things                              | distributed-systems   |        20 |        10 |      20 |    10 |     10 | Too little original technical substance              |

These are editorial reference judgements, not expected exact outputs of the heuristic. When reviewing the ranker, inspect false positives and false negatives and update the signals/version deliberately rather than silently tuning weights.
