# CurrencyAI dataset

No images are included. Model training must wait for a real, consented dataset.

## Raw collection and manifest

Place source images below `raw/` and create `raw/manifest.csv` with columns:

```csv
path,class_name,group_id
captures/note10_session01/front_001.jpg,10,note10_physical01_deviceA_session01
```

`group_id` is mandatory. It identifies one physical note/capture session/device session. All burst images, video frames, crops, front/back views, and near-duplicates from one capture session must share a group. `prepare_dataset.py` assigns whole groups to one split, preventing leakage of nearly identical images into train and test.

## Required diversity

For each of ₹10, ₹20, ₹50, ₹100, ₹200 and ₹500 collect front/back views, many physical notes, wear states, folds, minor damage, light levels, phone cameras, distances, orientations, backgrounds, hands/users and minor occlusion. `UNSUPPORTED_2000` needs equally diverse ₹2000 samples because it is a safety rejection class, never a valid denomination.

`OTHER_INVALID` should contain foreign banknotes, blank paper, documents, ID/debit/credit cards, books, newspapers, rectangular objects, phones/screens displaying currency, printed reproductions, non-currency scenes, unusable images and other unsupported inputs. Obtain permission and remove personal data from documents/cards.

Do not use mirrored notes, extreme hue shifts, destructive distortion, or split near-duplicate captures across partitions. Prefer independently captured physical notes in the test set.
