# DynaPrice – SRS Context Documentation

## 📌 Overview

**DynaPrice** is a Sentiment & Demand-Driven E-Commerce Pricing Engine that dynamically adjusts product prices based on:

* Customer review sentiment (qualitative data)
* Page views / demand (quantitative data)

The system replaces static pricing with **data-driven decision making**, helping sellers maximize profit and remain competitive.

---

## 🎯 Purpose of the System

The system is designed to:

* Convert **unstructured review text → numerical sentiment scores**
* Combine sentiment with **demand metrics (page views)**
* Generate **optimized product prices**
* Provide a **dashboard for visualization and decision support**

---

## 🧩 Core Modules (As per SRS)

### 1. Data Ingestion Module

* Accepts CSV/JSON input
* Contains:

  * Product data (price, page views)
  * Customer reviews (text)
* Responsibilities:

  * Parse data
  * Validate schema
  * Ensure numeric correctness

---

### 2. Sentiment Analysis Engine (VADER)

* Uses NLP (VADER)
* Responsibilities:

  * Preprocess text
  * Generate **compound sentiment score (-1 to +1)**
  * Aggregate scores per product

---

### 3. Pricing Decision Algorithm

* Core intelligence of the system
* Uses:

  * Sentiment Score
  * Page Views (Demand)
* Responsibilities:

  * Compute **Demand Multiplier**
  * Apply weighted formula
  * Enforce minimum price constraints
  * Output optimized price

---

### 4. Dashboard & Visualization

* Web-based UI (Next.js equivalent of Streamlit)
* Responsibilities:

  * Display:

    * Original vs Optimized prices
    * Sentiment trends
    * Demand trends
  * Allow:

    * Data upload
    * Parameter tuning (weights, margins)

---

## 👥 User Roles

### E-commerce Seller

* Uploads product + review data
* Views pricing recommendations

### System Admin

* Configures:

  * Pricing weights
  * Minimum margin
* Ensures system correctness

---

## ⚙️ Functional Requirements

### REQ-1: Data Upload

* System must allow CSV/JSON upload
* Must include product + review data

### REQ-2: Data Validation

* Ensure:

  * Page views are numeric
  * Prices are numeric
  * Required fields exist

### REQ-3: Sentiment Scoring

* Each review must be assigned a sentiment score using VADER

### REQ-4: Sentiment Aggregation

* Aggregate multiple reviews into a **single sentiment index per product**

### REQ-5: Demand Multiplier

* Combine:

  * Sentiment score
  * Page views
* Produce a multiplier for pricing

### REQ-6: Price Optimization

* Generate final recommended price using weighted logic

### REQ-7: Dashboard Display

* Show:

  * Original price
  * Recommended price
  * Supporting metrics

---

## ⚡ Non-Functional Requirements

### Performance

* Process up to 1000 reviews in < 5 seconds

### Safety

* Never recommend price below minimum margin

### Security

* Secure data handling (HTTPS)

### Reliability

* Maintain consistent performance

---

## 📊 Key Data Flow (DFD Mapping)

1. Seller uploads CSV
2. DataManager parses & validates
3. SentimentEngine processes reviews
4. PricingAlgorithm calculates prices
5. Dashboard displays results

---

## 🧠 Core Concept

### Sentiment Score

* Range: **-1 (negative) → +1 (positive)**

### Demand Factor

* Derived from page views

### Pricing Logic

Final Price =
Base Price × (1 + Sentiment Impact + Demand Impact)

---

## 🔐 Business Rules

* Price must not fall below **minimum margin**
* Only admin can finalize pricing decisions
* Prices should follow psychological pricing (.99 / .95)

---

## 📌 Assumptions

* Reviews are in English
* Input data is reasonably clean
* VADER lexicon is sufficient

---

## 🚀 Implementation Mapping (Next.js)

| SRS Module        | Implementation          |
| ----------------- | ----------------------- |
| Data Ingestion    | `/lib/data-manager`     |
| Sentiment Engine  | `/lib/sentiment-engine` |
| Pricing Algorithm | `/lib/pricing-engine`   |
| Dashboard UI      | `/app/dashboard`        |

---

## 📖 Reference

This document is derived from the official SRS:

"DynaPrice: Sentiment & Demand-Driven E-Commerce Pricing Engine" 

---

## ✅ Why This File Exists

This file helps:

* Developers understand system intent
* GitHub Copilot generate correct code
* Maintain alignment with SRS during implementation

---
