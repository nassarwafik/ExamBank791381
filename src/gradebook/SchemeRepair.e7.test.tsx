// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import SchemeRepair from "./SchemeRepair";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const proposal = {
  classId: "room", etag: "v7", changes: [{ index: 1, code: "CATEGORY_ID_DUPLICATE" }],
  scheme: { categories: [{ categoryId: "a", title: "شهري", weight: 40 }, { categoryId: "repair-1", title: "فصلي", weight: 60 }] }
};
const preview = "معاينة إصلاح المعرّفات", save = "حفظ إصلاح المعرّفات";

it("keeps preview and cancel read-only, then submits the reviewed scheme with its version", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(proposal)).mockResolvedValueOnce(Response.json(proposal))
    .mockResolvedValueOnce(Response.json({ ok: true, revision: 8 }));
  vi.stubGlobal("fetch", fetcher);
  const done = vi.fn();
  render(<SchemeRepair token="test" classId="room" onSaved={done} />);
  fireEvent.click(screen.getByText(preview));
  await screen.findByText(/فصلي/);
  fireEvent.click(screen.getByText("إلغاء"));
  expect(screen.queryByText(save)).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe("/api/class-gradebook?classId=room&resource=scheme-repair");
  fireEvent.click(screen.getByText(preview));
  fireEvent.click(await screen.findByText(save));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({ action: "scheme.save", classId: "room", scheme: proposal.scheme, etag: "v7" });
});

it("discards a stale preview and refuses a response for another class", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(proposal))
    .mockResolvedValueOnce(Response.json({ code: "STALE_SCHEME", error: "تغيّر المخطط" }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ ...proposal, classId: "other" }));
  vi.stubGlobal("fetch", fetcher);
  const done = vi.fn();
  render(<SchemeRepair token="test" classId="room" onSaved={done} />);
  fireEvent.click(screen.getByText(preview));
  fireEvent.click(await screen.findByText(save));
  await screen.findByText("تغيّر المخطط");
  expect(screen.queryByText(save)).toBeNull();
  fireEvent.click(screen.getByText(preview));
  await screen.findByText(/أعد تحميل سجل العلامات/);
  expect(screen.queryByText(save)).toBeNull();
  expect(done).not.toHaveBeenCalled();
});
