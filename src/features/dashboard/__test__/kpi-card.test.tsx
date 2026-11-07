import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { KpiCard, KpiCardSkeleton } from "../components/kpi-card";

describe("KpiCard", () => {
  it("renders the label, the value and the hint", () => {
    render(
      <KpiCard
        testId="kpi-gross"
        valueTestId="kpi-gross-value"
        label="Doanh thu gộp"
        value="128.450.000 ₫"
        hint="Giá trị đơn hàng"
      />,
    );

    expect(screen.getByTestId("kpi-gross")).toBeInTheDocument();
    expect(screen.getByText("Doanh thu gộp")).toBeInTheDocument();
    expect(screen.getByTestId("kpi-gross-value")).toHaveTextContent(
      "128.450.000 ₫",
    );
    expect(screen.getByText("Giá trị đơn hàng")).toBeInTheDocument();
  });

  it("marks the warning card as such, so the alert reads differently", () => {
    render(
      <KpiCard
        testId="kpi-pending"
        label="Chờ xuất kho"
        value="18 đơn"
        tone="warning"
      />,
    );

    const card = screen.getByTestId("kpi-pending");

    expect(card).toHaveAttribute("data-tone", "warning");
    expect(card.className).toContain("border-warning/60");
  });

  it("renders the action only when one is given", () => {
    const { rerender } = render(
      <KpiCard testId="kpi-orders" label="Đơn" value={3} />,
    );

    expect(screen.queryByRole("button")).toBeNull();

    rerender(
      <KpiCard
        testId="kpi-orders"
        label="Đơn"
        value={3}
        action={<button type="button">Xem</button>}
      />,
    );

    expect(screen.getByRole("button", { name: "Xem" })).toBeInTheDocument();
  });
});

describe("KpiCardSkeleton", () => {
  it("reserves the same height as the loaded card", () => {
    // CLS < 0.05: the placeholder and the real card must occupy the same box.
    const { rerender } = render(<KpiCardSkeleton testId="kpi-loading" />);

    const skeletonClass = screen.getByTestId("kpi-loading").className;
    expect(skeletonClass).toContain("min-h-32");

    rerender(<KpiCard testId="kpi-loaded" label="Đơn" value={3} />);

    expect(screen.getByTestId("kpi-loaded").className).toContain("min-h-32");
  });
});
