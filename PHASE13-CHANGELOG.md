# Phase 13: Alam Enterprise demo data and printed forms

- Demo data: one dealer only, **Alam Enterprise** (আলম এন্টারপ্রাইজ, পরিবেশক: মেঘনা গ্রুপ অব ইন্ডাস্ট্রিজ, G.E.M Gate, North Patenga, mobile 01688-251870).
- Products: only the 39 items printed on the Alam Enterprise cash memo / দৈনিক হিসাব (SKU MGI-001 … MGI-039, Bangla names as printed). Price and stock start at 0: owner sets the price (Products > Edit) and adds opening stock (Batches > Add stock batch).
- **ক্যাশ মেমো** (Orders > ক্যাশ মেমো): the printed cash memo, all products in two columns, ordered quantity / rate / amount filled in, সর্বমোট, discount / VAT / net / paid / due, বিঃদ্রঃ note, customer and seller signature.
- **চালান** (sales + delivery, per order): the দৈনিক হিসাব sheet with মূল্য, বাহির, ফেরত, বিক্রয়, সর্বমোট টাকা, অবশিষ্ট, ড্যামেজ. Delivered quantities fill in after the delivery man reconciles.
- **▤ দৈনিক হিসাব** button (Orders page): one দৈনিক হিসাব sheet per delivery man for the orders currently shown (use the Today / date filter).
- To see the new demo data press "Reset demo data" on the login page. Service worker cache v29.

## Test data (demo seed)
- **Prices and stock are demo placeholders** (not real Alam Enterprise rates): each product has a price and two batches (150 in stock after the seeded deliveries). Change them in Products.
- **8 shops** in Chattogram areas (Patenga, Halishahar, Agrabad, Chawkbazar, Bakalia, Kalurghat, GEC Circle, Pahartali), some with an opening due, some with none.
- **17 orders, every kind:** 8 delivered (fully paid, half paid, unpaid, with good returns, with wastage, with % discount, with fixed discount, with VAT), 2 out for delivery, 2 approved, 3 pending, 2 cancelled. Payments by cash, bKash, Nagad, cheque (with cheque no.) and bank transfer.
- **4 separate due collections** by the sales rep.
- Use "Reset demo data" on the login page to load it. Service worker cache v31.

## Orders page redesign
- New `css/orders-ui.css` (no Tailwind rebuild needed; service worker cache v32).
- **Status tiles** (All / Pending / Approved / Out for delivery / Delivered / Cancelled) with count and amount; tap to filter.
- **Serial number (#)** on every order row, and a **ক্রঃ নং serial for every item** in each order's expandable item list (tap "3 items"). Serial numbers also on the product list of the New order dialog.
- Card rows with a status colour bar, shop avatar, date, total, and Paid in full / Due amount for delivered orders; item list shows rate, amount, discount, VAT, returns/wastage, total, paid.
- Assign button now shows only for pending / approved orders. Mobile: cards, with a swipeable status strip.
