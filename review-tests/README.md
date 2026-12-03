# Review tests

Plain Node scripts (no packages). They load `js/journal.js` + `js/store.js` into a fake browser (in-memory localStorage) and call the store API directly, so they test logic, not screens.

Run from the project root:

    for f in review-tests/*.test.js; do echo "== $f"; node $f | tail -3; done

Each script prints PASS / FAIL lines and a final "N passed, M failed". Copy one as a template for a new module (log in as owner `01800000001`, add stock with `addInitialStock`, create a shop with `saveCustomer`, etc.). Logins: owner 01800000001, operator ...02, salesman ...03, delivery ...04, password 123456.
