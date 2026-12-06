/-
Challenge file: Bézout's identity and Euclid's lemma, stated with `sorry`.

There is no `Solution/Euclid.lean` yet: these statements are written and not proved.
-/
import Demo.Defs

namespace Demo

/-- **Lemma (Bézout).** There are integers `x`, `y` with `a x + b y = gcd a b`. -/
theorem bezout (a b : Nat) :
    ∃ x y : Int, (a : Int) * x + (b : Int) * y = (Nat.gcd a b : Int) := by
  sorry

/-- **Lemma (Euclid).** A prime that divides a product divides one of the factors. -/
theorem euclid_lemma (p a b : Nat) (hp : IsPrime p) (h : p ∣ a * b) : p ∣ a ∨ p ∣ b := by
  sorry

end Demo
