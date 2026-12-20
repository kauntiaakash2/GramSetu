"""Exact provisional economics for a full-demand, single-shipment scenario."""

from datetime import date
from fractions import Fraction
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Grams = Annotated[int, Field(strict=True, ge=0, le=1_000_000_000)]
Paise = Annotated[int, Field(strict=True, ge=0, le=100_000_000_000_000)]
Positive = Annotated[int, Field(strict=True, gt=0)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Cost(Strict):
    category: Literal["transport", "packaging", "handling", "other"]
    borne_by: Literal["farmer", "buyer", "fpo"]
    amount_paise: Paise


class Quote(Strict):
    product_id: UUID
    grade: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)
    ]
    quantity_g: Annotated[Grams, Field(gt=0)]
    price_paise_per_kg: Annotated[Positive, Field(le=100_000_000)]
    quoted_at: date
    valid_until: date
    payment_terms: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)
    ]

    @model_validator(mode="after")
    def dates(self):
        if self.valid_until < self.quoted_at:
            raise ValueError("Invalid validity interval")
        return self


class Scenario(Strict):
    rejected_g: Grams
    salvage_paise: Paise = 0
    salvage_note: str = Field(default="", max_length=200)
    costs: list[Cost] = Field(max_length=12)
    quote: Quote | None = None

    @model_validator(mode="after")
    def validate_sources(self):
        if len({(c.category, c.borne_by) for c in self.costs}) != len(self.costs):
            raise ValueError("Duplicate cost category and responsible party")
        if self.salvage_paise and (
            not self.rejected_g or not self.salvage_note.strip()
        ):
            raise ValueError("Document the expected revenue from rejected produce")
        return self


class Ratio(Strict):
    numerator: str
    denominator: str


class Comparison(Strict):
    alternative_paise: int
    difference_paise: int
    advantage_percent: Ratio | None
    parity_rejection_g: int | None


class Entitlement(Strict):
    farmer_id: UUID
    accepted_g: int
    entitlement_paise: int


class Projection(Strict):
    projected_dispatch_g: int
    accepted_g: int
    rejected_g: int
    contract_gross_paise: int
    expected_gross_paise: int
    farmer_cost_paise: int
    salvage_paise: int
    net_paise: int
    net_paise_per_kg: Ratio
    comparison: Comparison | None
    entitlements: list[Entitlement]
    review_required: bool


def distribute(total: int, weights: dict):
    """Allocate a nonnegative total by exact remainder, then stable ID."""
    scale = sum(weights.values())
    if not scale:
        if total:
            raise ValueError("Positive total requires positive weight")
        return dict.fromkeys(weights, 0)
    quotients = {k: divmod(total * w, scale) for k, w in weights.items()}
    shares = {k: q for k, (q, _) in quotients.items()}
    for k in sorted(weights, key=lambda k: (-quotients[k][1], k))[
        : total - sum(shares.values())
    ]:
        shares[k] += 1
    return shares


def gross(grams, price):
    return (grams * price + 500) // 1000


def ratio(value):
    return {"numerator": str(value.numerator), "denominator": str(value.denominator)}


def calculate(order, scenario: Scenario, weights: dict, as_of: date):
    grams = order["requested_g"]
    price = order["price_paise_per_kg"]
    if scenario.rejected_g > grams:
        raise ValueError("Rejection exceeds projected dispatch")
    accepted = grams - scenario.rejected_g
    revenue = gross(accepted, price)
    deduction = sum(c.amount_paise for c in scenario.costs if c.borne_by == "farmer")
    net = revenue + scenario.salvage_paise - deduction
    comparison = None
    quote = scenario.quote
    if (
        quote
        and quote.product_id == order["product_id"]
        and quote.grade == order["grade"]
        and quote.quantity_g == grams
        and quote.quoted_at <= as_of <= quote.valid_until
    ):
        alternative = gross(grams, quote.price_paise_per_kg)
        delta = net - alternative
        # Largest integer rejection still reaching trader proceeds, with fixed costs and salvage.
        lo, hi = -1, grams + 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if (
                gross(grams - mid, price) + scenario.salvage_paise - deduction
                >= alternative
            ):
                lo = mid
            else:
                hi = mid
        comparison = {
            "alternative_paise": alternative,
            "difference_paise": delta,
            "advantage_percent": ratio(Fraction(100 * delta, alternative))
            if alternative
            else None,
            "parity_rejection_g": lo if lo >= 0 else None,
        }
    lines = []
    if sum(weights.values()) == grams:
        accepted_weights = distribute(accepted, weights)
        revenues = distribute(revenue, accepted_weights)
        costs = distribute(deduction, weights)
        salvage = distribute(
            scenario.salvage_paise,
            {k: w - accepted_weights[k] for k, w in weights.items()},
        )
        lines = [
            {
                "farmer_id": str(k),
                "accepted_g": accepted_weights[k],
                "entitlement_paise": revenues[k] + salvage[k] - costs[k],
            }
            for k in sorted(weights)
        ]
    return {
        "projected_dispatch_g": grams,
        "accepted_g": accepted,
        "rejected_g": scenario.rejected_g,
        "contract_gross_paise": gross(grams, price),
        "expected_gross_paise": revenue,
        "farmer_cost_paise": deduction,
        "salvage_paise": scenario.salvage_paise,
        "net_paise": net,
        "net_paise_per_kg": ratio(Fraction(1000 * net, grams)),
        "comparison": comparison,
        "entitlements": lines,
        "review_required": net < 0
        or any(line["entitlement_paise"] < 0 for line in lines),
    }
