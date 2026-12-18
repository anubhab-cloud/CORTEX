# Propositional reasoning

The bounded precedence parser in [logic.py](../apps/api/app/engines/logic.py) supports NOT, AND, XOR, OR, IMPLIES and BICONDITIONAL and their symbols. Parentheses override precedence. Implication associates to the right. Parse errors locate the relevant character. Inputs have at most 64 tokens per expression and eight variables across the pair.

The engine evaluates each of the 2ⁿ assignments over the ordered expression tree. Intermediate subexpressions appear as columns. Equivalence requires identical results on every row. Entailment requires that whenever the first expression is true, the second is true. Try P → Q versus ¬P ∨ Q for four matching rows. P ∧ ¬P is a contradiction. P ∨ ¬P is a tautology.
