# Testing Deliverables

## 1) Black-box Testing (Equivalence Partitioning + Boundary Value Analysis)

Target modules:
- `lib/data-manager/index.ts`
- `lib/pricing-engine/index.ts`
- `lib/sentiment-engine/index.ts`

Automated test file:
- `tests/unit/blackbox-boundary.test.ts`

Covered partitions and boundaries:
1. Schema validation partitions:
   - valid CSV row schema
   - missing required column
   - empty data
2. Demand normalization boundaries:
   - lower bound `views = 0`
   - upper bound `views = maxViews`
   - overflow `views > maxViews` (clamp to 1)
   - invalid negative `views`
   - zero `maxViews`
3. Sentiment labeling boundaries around thresholds:
   - `score = 0.0501` -> positive
   - `score = 0.05` -> neutral
   - `score = -0.05` -> neutral
   - `score = -0.0501` -> negative
4. Invalid numeric partition for `base_price < 0`.

## 2) White-box Testing (Basis Path)

Automated test file:
- `tests/unit/whitebox-basis-path.test.ts`

Basis-path objective:
- Cover independent control-flow paths in recommendation rationale and data consistency checks.

Independent paths covered:
1. `sentiment > 0.1 && demand > 0.6`
2. `sentiment < -0.1 && demand < 0.4`
3. `sentiment < 0` fallback branch
4. final default branch
5. conflicting product data exception path

## 3) Selenium Test Automation

Automated test script:
- `tests/selenium/dashboard-flow.mjs`

Scenario automated:
1. Open home page.
2. Navigate to dashboard.
3. Upload `demo.csv`.
4. Click pipeline run button.
5. Assert success banner text.
6. Assert result table has one or more rows.

Run command:

```bash
npm run e2e:selenium
```

Precondition:
- App must be running at `http://localhost:3000`.
- Override base URL with `E2E_BASE_URL`.
