/-
The greatest common divisor: the two halves of its characterization, taken from the core library.
-/
import Demo.Defs

namespace Demo

/-- `gcd a b` divides both `a` and `b`. -/
theorem gcd_common (a b : Nat) : Nat.gcd a b ∣ a ∧ Nat.gcd a b ∣ b :=
  ⟨Nat.gcd_dvd_left a b, Nat.gcd_dvd_right a b⟩

/-- Every common divisor of `a` and `b` divides `gcd a b`. -/
theorem common_dvd_gcd {a b d : Nat} (ha : d ∣ a) (hb : d ∣ b) : d ∣ Nat.gcd a b :=
  Nat.dvd_gcd ha hb

end Demo
