/-
Prime divisors.
-/
import Demo.Defs

namespace Demo

/-- Every natural number `n ≥ 2` has a prime divisor. -/
theorem exists_prime_factor : ∀ n : Nat, 2 ≤ n → ∃ p, IsPrime p ∧ p ∣ n := by
  intro n
  induction n using Nat.strongRecOn with
  | ind n ih =>
    intro hn
    by_cases hp : IsPrime n
    · exact ⟨n, hp, Nat.dvd_refl n⟩
    · -- `n` is not prime, so some divisor `d` is neither `1` nor `n`.
      have hex : ∃ d, d ∣ n ∧ d ≠ 1 ∧ d ≠ n := by
        apply Classical.byContradiction
        intro hno
        apply hp
        refine ⟨hn, fun d hd => ?_⟩
        apply Classical.byContradiction
        intro hd'
        exact hno ⟨d, hd, fun h => hd' (Or.inl h), fun h => hd' (Or.inr h)⟩
      obtain ⟨d, hd, hd1, hdn⟩ := hex
      have hdpos : 0 < d := Nat.pos_of_dvd_of_pos hd (by omega)
      have hdle : d ≤ n := Nat.le_of_dvd (by omega) hd
      -- `2 ≤ d < n`: apply the induction hypothesis to `d`.
      obtain ⟨p, hp', hpd⟩ := ih d (by omega) (by omega)
      exact ⟨p, hp', Nat.dvd_trans hpd hd⟩

end Demo
