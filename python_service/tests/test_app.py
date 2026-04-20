import pytest

from python_service.app import InventoryItem, reorder_decision


def test_reorder_when_below_threshold():
    assert reorder_decision(InventoryItem("A1", 3), threshold=5) == "REORDER:A1"


def test_hold_when_above_threshold():
    assert reorder_decision(InventoryItem("A1", 20), threshold=5) == "HOLD:A1"


def test_threshold_boundary_equal_triggers_reorder():
    assert reorder_decision(InventoryItem("A1", 5), threshold=5) == "REORDER:A1"


def test_negative_threshold_raises():
    with pytest.raises(ValueError):
        reorder_decision(InventoryItem("A1", 2), threshold=-1)


def test_negative_units_raises():
    with pytest.raises(ValueError):
        reorder_decision(InventoryItem("A1", -2), threshold=1)
