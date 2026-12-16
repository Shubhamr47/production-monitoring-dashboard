import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataTable } from "@/components/dashboard/app-shell";

describe("DataTable pagination", () => {
  it("renders one page at a time while retaining filtered counts and full search", async () => {
    const rows = Array.from({ length: 120 }, (_, index) => ({
      id: `record-${index}`,
      name: `Record ${index}`,
    }));
    const columns = [{ key: "name" as const, label: "Name" }];
    render(
      <DataTable
        title="Production records"
        rows={rows}
        columns={columns}
        searchPlaceholder="Search records"
        searchValue={(row) => row.name}
      />,
    );

    expect(screen.getAllByRole("row")).toHaveLength(51);
    expect(screen.getByText("120 of 120 records")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Record 50")).toBeInTheDocument();
    expect(screen.queryByText("Record 0")).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search records" }), { target: { value: "Record 119" } });
    await waitFor(() => expect(screen.getByText("Record 119")).toBeInTheDocument());
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("1 of 120 records")).toBeInTheDocument();
  });
});