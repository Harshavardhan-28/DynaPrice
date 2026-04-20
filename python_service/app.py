from dataclasses import dataclass


@dataclass
class InventoryItem:
    sku: str
    units: int


def reorder_decision(item: InventoryItem, threshold: int = 10) -> str:
    if threshold < 0:
        raise ValueError("threshold cannot be negative")

    if item.units < 0:
        raise ValueError("units cannot be negative")

    if item.units <= threshold:
        return f"REORDER:{item.sku}"

    return f"HOLD:{item.sku}"


if __name__ == "__main__":
    sample = InventoryItem(sku="SKU-100", units=7)
    print(reorder_decision(sample))
