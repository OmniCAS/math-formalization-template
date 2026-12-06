/-
Challenge file for `comparator` (https://github.com/leanprover/comparator).

It states the characterization of the greatest common divisor with `sorry` as proof.
`Solution/Gcd.lean` must prove the very same statement. The statement uses only the core library.
-/
import Demo.Defs

namespace Demo

/-- **Theorem (greatest common divisor).** `gcd a b` divides `a` and `b`, and every common
divisor of `a` and `b` divides `gcd a b`. -/
theorem gcd_greatest (a b : Nat) :
    (Nat.gcd a b ∣ a ∧ Nat.gcd a b ∣ b) ∧ ∀ d : Nat, d ∣ a → d ∣ b → d ∣ Nat.gcd a b := by
  sorry

end Demo
