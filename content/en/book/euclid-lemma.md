## Intuition

A prime has only two divisors; that is the definition. Euclid's lemma says something else: a prime cannot be split by multiplication either, with one part hidden in \(a\) and another in \(b\). A composite number can: \(6\mid 4\cdot 9\), yet \(6\nmid4\) and \(6\nmid9\), because the two factors of \(6=2\cdot3\) land in \(4\) and in \(9\).

Unique factorization rests on exactly this property. It cannot be read off from “only two divisors”; the proof goes through the greatest common divisor.

## Proof

Suppose \(p\nmid a\); we show \(p\mid b\).

The number \(\gcd(p,a)\) divides \(p\) ([[gcd-greatest]]), so it is \(1\) or \(p\). It also divides \(a\), and \(p\nmid a\), so \(\gcd(p,a)=1\).

By [[bezout]] there are integers \(x,y\) with \(px+ay=1\). Multiply by \(b\):

\[
pbx+aby=b .
\]

Both terms on the left are divisible by \(p\): the first obviously, the second because \(p\mid ab\). Hence \(p\mid b\).

## Example

\(p=7\), \(a=10\), \(b=21\): \(7\mid210\) and \(7\nmid10\). Here \(\gcd(7,10)=1\) and \(7\cdot3+10\cdot(-2)=1\). Multiplying by \(21\): \(7\cdot63+210\cdot(-2)=21\); both terms are multiples of \(7\), so \(7\mid21\).

## Role in the whole proof

Every step of [[factor-unique]] uses it: from \(p_r\mid q_1\cdots q_s\) one gets that \(p_r\) divides some \(q_j\).

## In the formalization

The primes of the statement are `IsPrime` of `Demo/Defs.lean`. The coefficients in Bézout's identity may be negative, so that lemma is stated over the integers; the conclusion here is still divisibility of natural numbers.

## Sources

- Euclid, *Elements*, Book VII, Proposition 30.
- Hardy–Wright, Theorem 3.
