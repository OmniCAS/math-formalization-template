## Intuition

There are two ways to say “greatest common divisor”. By size: the largest of the common divisors. By divisibility: a common divisor that every other common divisor divides. The theorem of this section says that the number computed by the Euclidean algorithm satisfies the second description.

The second description is stronger and easier to use. It does not compare sizes, and it holds for \(a=b=0\) as well: then \(\gcd(0,0)=0\), every number is a common divisor, and every number divides \(0\).

## Proof

By strong induction on \(a\).

If \(a=0\), then \(\gcd(0,b)=b\). The number \(b\) divides \(0\) and \(b\); the conclusion of the second claim is its hypothesis \(d\mid b\).

If \(a>0\), write \(b=aq+r\) with \(r=b\bmod a<a\), and put \(g=\gcd(r,a)\); by definition this is \(\gcd(a,b)\). Since \(r<a\), the induction hypothesis applies to \((r,a)\):

- \(g\mid r\) and \(g\mid a\), hence \(g\mid aq+r=b\).
- If \(d\mid a\) and \(d\mid b\), then \(d\mid b-aq=r\), and so \(d\mid g\).

## Example

\(\gcd(252,105)=21\) (the steps of the algorithm are in [[example-gcd]]). The common divisors of \(252\) and \(105\) are \(1,3,7,21\), and each of them divides \(21\).

## Role in the whole proof

The theorem is used twice later. The induction in [[bezout]] has the same shape, carrying a pair of coefficients along. The proof of [[euclid-lemma]] uses that \(\gcd(p,a)\) divides \(p\) to conclude that it is \(1\) or \(p\).

## In the formalization

The Lean statement writes the two claims as one conjunction:

\[
\bigl(\gcd(a,b)\mid a\ \wedge\ \gcd(a,b)\mid b\bigr)\ \wedge\ \forall d,\ \bigl(d\mid a\to d\mid b\to d\mid\gcd(a,b)\bigr).
\]

The core library defines `Nat.gcd` by the Euclidean algorithm, and the two claims are `Nat.gcd_dvd_left`, `Nat.gcd_dvd_right` and `Nat.dvd_gcd` there, so the Lean proof only puts them together. The statement is in `Challenge/Gcd.lean` and the proof in `Solution/Gcd.lean`.

## Sources

- Euclid, *Elements*, Book VII, Proposition 2 and its porism.
