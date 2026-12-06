/-
Solution file for `comparator`: the statement of `Challenge/Gcd.lean`, proved by the development
in `Demo/`.
-/
import Demo.Gcd

namespace Demo

/-- **Theorem (greatest common divisor).** `gcd a b` divides `a` and `b`, and every common
divisor of `a` and `b` divides `gcd a b`. -/
theorem gcd_greatest (a b : Nat) :
    (Nat.gcd a b ∣ a ∧ Nat.gcd a b ∣ b) ∧ ∀ d : Nat, d ∣ a → d ∣ b → d ∣ Nat.gcd a b :=
  ⟨gcd_common a b, fun _ ha hb => common_dvd_gcd ha hb⟩

end Demo
