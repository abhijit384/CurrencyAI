import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
def test_metadata_contract():
    metadata=json.loads((ROOT/"config/model_metadata.json").read_text()); classes=json.loads((ROOT/"config/classes.json").read_text())["classes"]
    assert metadata["class_order"] == classes; assert [metadata["input_width"],metadata["input_height"],metadata["channels"]] == [224,224,3]; assert classes[6] == "UNSUPPORTED_2000"; assert len(classes) == 8
