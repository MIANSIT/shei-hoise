import { useEffect, useRef, useState } from "react";
import { Button, Divider, Input, Space } from "antd";
import { UserAddOutlined, SearchOutlined } from "@ant-design/icons";
import { useTranslation } from "@/lib/hook/useTranslation";

interface PageHeaderProps {
  onAddCustomer: () => void;
  /** The search currently applied (from the URL), shown in the box on load. */
  searchValue?: string;
  onSearchChange: (value: string) => void;
}

/** Wait after the last keystroke before searching, so typing a phone number runs one search, not one per digit. */
const SEARCH_DEBOUNCE_MS = 300;

export function PageHeader({ onAddCustomer, searchValue = "", onSearchChange }: PageHeaderProps) {
  const t = useTranslation();
  const [input, setInput] = useState(searchValue);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const applySearch = (value: string, immediate = false) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (immediate) {
      onSearchChange(value);
      return;
    }
    timerRef.current = setTimeout(() => onSearchChange(value), SEARCH_DEBOUNCE_MS);
  };

  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        {/* Left Title Section */}
        <div className="w-full sm:w-80">
          <Space.Compact className="w-full ">
            <Input
              placeholder={t.admin.customerSearchPlaceholder}
              allowClear
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                // The clear button empties the box: show everyone again at once.
                applySearch(e.target.value, e.target.value === "");
              }}
              onPressEnter={() => applySearch(input, true)}
              size="large"
            />
            <Button
              type="primary"
              size="large"
              icon={<SearchOutlined />}
              aria-label={t.admin.customerSearchPlaceholder}
              onClick={() => applySearch(input, true)}
            />
          </Space.Compact>
        </div>

        {/* Right Section: Add Button */}
        <div className="flex flex-wrap gap-3">
          <Button
            type="primary"
            icon={<UserAddOutlined />}
            size="large"
            onClick={onAddCustomer}
            className="h-12"
          >
            {t.admin.customerAddBtn}
          </Button>
        </div>
      </div>

      <Divider className="my-4!" />
    </div>
  );
}
