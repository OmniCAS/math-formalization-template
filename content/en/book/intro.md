Every natural number greater than 1 is a product of primes, for instance \(360=2^3\cdot3^2\cdot5\), and apart from the order of the factors there is only one way to write it. This is the fundamental theorem of arithmetic ([[fta]]).

## How to read this book

Part I is preliminary: divisibility, primes, strong induction, then the greatest common divisor and Bézout's identity. A reader who knows elementary number theory can start at [the route of the proof](#/p/route). Part II proves the two halves of the theorem: a factorization exists, and it is unique.

Each section treats one statement. The statement is at the top of the page; the right column lists what it depends on, what uses it, the Lean declaration it corresponds to, and its page in the paper.

## What the marks mean

The mark next to each statement is its state in Lean: certified (the proof passed comparator), proved, stated, or not started; a definition that has been written is marked defined; notions already in the library and examples that will not be formalized are marked separately. The whole picture is on the [dependency graph](#/dag), and the Lean declarations one by one are on the [Lean page](#/lean).

## The paper

The book is written to be understood: it is slower and has examples and explanations. The compact version of the same proof is [this project's paper](#/paper/site-paper), which can be read on the site: on every page, the side panel lists the statements on that page.
