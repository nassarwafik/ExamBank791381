const { mutatePlace, PlaceRefused } = require("./places");
const { mutateLedger, endPlacement, activePlacementAt } = require("./ledger");

// TV3 — «تطوعي+»: a placement touches TWO documents, the place (its seats: the capacity) and the student's ledger (the placement).
// There is no transaction across documents, so the order is fixed and every step is a conditional write:
//   approve  1. reserve the seat on the place (refused when full: «place-full»);  2. write the placement in the ledger;
//            if step 2 is refused, the seat is released again (a seat without a placement never stays).
//   end      1. end the placement in the ledger;  2. release the seat.
// A seat is therefore only ever an over-count for the instant between two writes, never an under-count: capacity is never exceeded.

/** Reserves a seat for `userId` at the place. Idempotent for a student who already holds one. */
async function reserveSeat(container, centerId, placeId, userId, at) {
  await mutatePlace(container, centerId, placeId, place => {
    if (place.seats.includes(userId)) return place;
    if (place.seats.length >= place.capacity) throw new PlaceRefused("VOLUNTEER_PLACE_FULL");
    return { ...place, seats: [...place.seats, userId], updatedAt: at };
  });
}
async function releaseSeat(container, centerId, placeId, userId, at) {
  await mutatePlace(container, centerId, placeId, place => (place.seats.includes(userId) ? { ...place, seats: place.seats.filter(u => u !== userId), updatedAt: at } : place));
}

/**
 * Ends every active placement at a place that was rejected or suspended (ADR 0007: the student sees that the place ended it), then
 * releases the seats. → the number of placements ended. A student whose ledger has no active placement there is only released.
 */
async function endPlacementsAt(container, centerId, place, reason, { at, by, endedOn }) {
  let ended = 0;
  for (const userId of place.seats) {
    await mutateLedger(container, centerId, userId, ledger => {
      const p = activePlacementAt(ledger, place.placeId);
      if (!p) return { ledger, result: null, at };
      ended++;
      return endPlacement(ledger, { placementId: p.placementId, reason, endedOn, at, by });
    });
    await releaseSeat(container, centerId, place.placeId, userId, at);
  }
  return ended;
}

module.exports = { reserveSeat, releaseSeat, endPlacementsAt };
