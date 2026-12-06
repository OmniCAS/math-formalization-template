/-
Trusted definitions.

Everything a statement in `Challenge/` refers to, and that is not already in the Lean core
library, is defined here. To know what has been proved, read this file and `Challenge/`.
-/

namespace Demo

/-- A natural number `p` is prime if `p ≥ 2` and its only divisors are `1` and `p`. -/
def IsPrime (p : Nat) : Prop :=
  2 ≤ p ∧ ∀ d : Nat, d ∣ p → d = 1 ∨ d = p

end Demo
