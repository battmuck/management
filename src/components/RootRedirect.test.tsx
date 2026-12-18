import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { RootRedirect } from "./RootRedirect";

const Where = () => {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search + l.hash}</div>;
};

describe("root redirect", () => {
  it("keeps the query string and hash", () => {
    render(
      <MemoryRouter initialEntries={["/?fbclid=abc&utm_source=facebook#top"]}>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/management" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("where").textContent).toBe("/management?fbclid=abc&utm_source=facebook#top");
  });
});
