# Retrieval contract (plan.md, Phase 1)

Every money question resolves to one query, answered only from saved records of the person asked about.

```
{ person: id | "all" | unknown(name) | ambiguous([ids]), measure, period, language }
```

| Measure | Meaning | Default period | Source |
|---|---|---|---|
| `balance_due` | Salary still to receive from an employer for the month (`due − salary received`) | this month | `computePayday` (entries + salary payments + that month's pay terms) |
| `advance_in` | Advances received from the person | this month | `Entry` type `advance`, confirmed, not deleted |
| `salary_received` | Salary payments received from the person | this month | `SalaryPayment` |
| `to_pay` | Money still owed to the person (planned − paid against it) | as of today | `LedgerEntry` obligations / payments that settle them |
| `paid_out` | Money paid to the person | all dates | `LedgerEntry` `payment_out` |
| job measures | Service receipts / price for a job | as said | existing `lookup.ts` (unchanged in Phase 1) |

## Everyday phrasing → measure

| She says | Employer (household) | Person (someone she pays) |
|---|---|---|
| "X का कितना हुआ", "X ka hisaab", "How much does X owe me?" | `balance_due` | `to_pay` |
| "X ka advance kitna hua" (no direction verb) | `advance_in` | `to_pay` if money is owed to them, else `advance_in` |
| "X se kitna advance mila" | `advance_in` | `advance_in` |
| "X se kitni tankhwah mili" | `salary_received` | `salary_received` |
| "X ko kitna dena baaki hai" | `to_pay` | `to_pay` |
| "Maine X ko kitna diya" | `paid_out` | `paid_out` |

**Decision (provisional, plan.md §7.1):** "X का कितना हुआ" for an employer means the balance still to receive this month. The mapping lives in one place (`resolve()` in `src/lib/assistant.ts`, the `balance` branch) so it can change if the field interviews say workers mean something else.

## Rules

1. **Strict scoping.** Records are read by the person's id (`[household_id+date]`, `party_id` indexes). An answer never includes another person's rows.
2. **Unknown name.** If the name is not saved, the answer says so ("Gupta ji is not in your diary yet"). It never falls back to someone similar or to everyone's total.
3. **No name at all.** "Kitna hua?" with no name and no recent context asks "whose?". Totals across people are given only when she asks for everyone ("sab", "sabka", "सगळ्यांचा", "everyone").
4. **Duplicate names.** When the words match two saved people equally ("Sharma" → Sharma ji, Sharma aunty), the answer names both and asks which.
5. **Direction by role.** An advance from an employer is incoming. The app asks "pay or receive?" only when the same person has both incoming advances and money owed to them, and recent context does not settle it.
6. **Context fills, never overrides.** A follow-up ("aur pichhle mahine?") reuses the last person, measure and language for 10 minutes. Anything she says explicitly wins.
7. **Zero vs unknown.** Every measure returns `amount` and `recorded`. `recorded: true, amount: 0` is a real ₹0. `recorded: false` is "nothing recorded" and is never shown as ₹0.
8. **Read-only.** Questions never write. The retrieval suite checks table counts before and after every question.

## Worked examples (demo ledger)

| Utterance | Person | Measure | Period | Answer |
|---|---|---|---|---|
| Sharma ji का कितना हुआ | Sharma ji | balance_due | this month | ₹2,700 |
| Sharma ji ka advance kitna hua | Sharma ji | advance_in | this month | ₹300 |
| Aur pichhle mahine? | Sharma ji | advance_in | last month | ₹200 |
| Mehta ji se kitna advance mila? | Mehta ji | advance_in | this month | nothing recorded |
| Ramesh bhai ka kitna hua? | Ramesh bhai | to_pay | as of today | ₹300 |
| Gupta ji ka kitna hua? | unknown | — | — | "Gupta ji is not in your diary yet." |

Tests: `src/lib/retrieval.test.ts`.
