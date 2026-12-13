"use client";

import { useEffect, useState } from "react";
import { Modal, Button, Form, Input, Switch, DatePicker } from "antd";
import dayjs from "dayjs";
import { EditOutlined } from "@ant-design/icons";
import { Plus } from "lucide-react";
import { ImageUploader } from "@/app/components/admin/dashboard/store-settings/storeCard/ImageUploader";
import { HERO_BUTTON_POSITIONS, type HeroButtonPosition, type HeroSlide } from "@/lib/types/heroSlide";

type ModalMode = "create" | "edit";

export interface SlideFormValues {
  headline?: string | null;
  subtext?: string | null;
  button_text?: string | null;
  button_link?: string | null;
  button_position?: HeroButtonPosition | null;
  button_position_mobile?: HeroButtonPosition | null;
  button_new_tab: boolean;
  /** ISO time the sale ends; null = no countdown. */
  ends_at?: string | null;
  is_active: boolean;
}

interface ButtonPositionPickerProps {
  value?: HeroButtonPosition | null;
  onChange?: (value: HeroButtonPosition | null) => void;
  /** Shown when nothing is picked. */
  emptyText?: string;
}

/** 3×3 grid: pick where the button sits on the banner. Click the active cell again to clear it. */
function ButtonPositionPicker({
  value,
  onChange,
  emptyText = "Default: under the headline",
}: ButtonPositionPickerProps) {
  return (
    <div>
      <div
        className="grid grid-cols-3 gap-1 w-48 aspect-16/7 p-1 rounded-lg border border-border bg-muted"
        role="radiogroup"
        aria-label="Button position"
      >
        {HERO_BUTTON_POSITIONS.map((pos) => {
          const active = value === pos;
          return (
            <button
              key={pos}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={pos.replace("-", " ")}
              onClick={() => onChange?.(active ? null : pos)}
              className={`rounded transition-colors ${active ? "bg-primary" : "bg-background hover:bg-primary/30"}`}
            />
          );
        })}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {value ? value.replace("-", " ") : emptyText}
      </p>
    </div>
  );
}

interface SlideFormModalProps {
  open: boolean;
  mode: ModalMode;
  editingSlide: HeroSlide | null;
  submitting: boolean;
  onSubmit: (values: SlideFormValues, file: File | null, mobile: { file: File | null; remove: boolean }) => void;
  onCancel: () => void;
}

export default function SlideFormModal({
  open,
  mode,
  editingSlide,
  submitting,
  onSubmit,
  onCancel,
}: SlideFormModalProps) {
  const [form] = Form.useForm<SlideFormValues>();
  const [file, setFile] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [mobileFile, setMobileFile] = useState<File | null>(null);
  // The uploader's remove button sends null: on a slide that had a phone image, that means "take it away".
  const [removeMobile, setRemoveMobile] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setImageError(null);
    setMobileFile(null);
    setRemoveMobile(false);
    if (mode === "edit" && editingSlide) {
      form.setFieldsValue({
        headline: editingSlide.headline ?? undefined,
        subtext: editingSlide.subtext ?? undefined,
        button_text: editingSlide.button_text ?? undefined,
        button_link: editingSlide.button_link ?? undefined,
        button_position: editingSlide.button_position,
        button_position_mobile: editingSlide.button_position_mobile,
        button_new_tab: editingSlide.button_new_tab ?? false,
        ends_at: editingSlide.ends_at ?? null,
        is_active: editingSlide.is_active,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ is_active: true, button_new_tab: false, button_position: null, button_position_mobile: null, ends_at: null });
    }
  }, [open, mode, editingSlide, form]);

  const handleOk = async () => {
    if (mode === "create" && !file) {
      setImageError("A slide image is required.");
      return;
    }
    try {
      const values = await form.validateFields();
      onSubmit(values, file, { file: mobileFile, remove: removeMobile && !mobileFile });
    } catch {
      /* inline errors shown by Ant Design */
    }
  };

  const handleCancel = () => {
    if (!submitting) onCancel();
  };

  return (
    <Modal
      open={open}
      onCancel={handleCancel}
      width={520}
      maskClosable={!submitting}
      closable={!submitting}
      styles={{ body: { borderRadius: 20, padding: 0 } }}
      title={
        <div className="flex items-center gap-3 px-6 pt-5 pb-4 border-b border-border">
          <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center shrink-0">
            {mode === "create" ? (
              <Plus size={16} className="text-primary-foreground" strokeWidth={2.5} />
            ) : (
              <EditOutlined style={{ color: "var(--primary-foreground)", fontSize: 14 }} />
            )}
          </div>
          <span className="text-base font-bold text-foreground">
            {mode === "create" ? "Add Hero Slide" : "Edit Hero Slide"}
          </span>
        </div>
      }
      footer={
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-border">
          <Button className="rounded-xl h-9 font-medium" onClick={handleCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button type="primary" loading={submitting} onClick={handleOk} className="rounded-xl h-9 font-semibold">
            {mode === "create" ? "Add Slide" : "Save Changes"}
          </Button>
        </div>
      }
    >
      <div className="px-6 pt-5 pb-2">
        <ImageUploader
          // The uploader keeps its own preview, so it is rebuilt every time the form opens: adding a second slide must not
          // start with the first slide's image.
          key={`${open ? "open" : "closed"}-${mode}-${editingSlide?.id ?? "new"}`}
          value={editingSlide?.image_url}
          onChange={(f) => {
            setFile(f);
            if (f) setImageError(null);
          }}
          label="Slide Image"
          aspectHint="16:5 recommended"
        />
        {imageError && <p className="mt-1 text-xs text-destructive">{imageError}</p>}

        <div className="mt-4">
          <ImageUploader
            key={`mobile-${open ? "open" : "closed"}-${mode}-${editingSlide?.id ?? "new"}`}
            value={editingSlide?.mobile_image_url ?? undefined}
            onChange={(f) => {
              setMobileFile(f);
              setRemoveMobile(f === null);
            }}
            label="Phone Image (optional)"
            aspectHint="4:5 recommended"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            A taller picture just for phones. If you skip it, phones show the Slide Image above.
          </p>
        </div>

        <Form form={form} layout="vertical" className="mt-4">
          <Form.Item name="headline" label="Headline (optional)">
            <Input placeholder="e.g. Autumn Edit, Curated For You" maxLength={120} className="rounded-lg h-9.5" />
          </Form.Item>
          <Form.Item name="subtext" label="Subtext (optional)">
            <Input.TextArea placeholder="A short line under the headline" maxLength={240} rows={2} className="rounded-lg" />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-4">
            <Form.Item name="button_text" label="Button Text (optional)">
              <Input placeholder="e.g. Shop Now" maxLength={40} className="rounded-lg h-9.5" />
            </Form.Item>
            <Form.Item
              name="button_link"
              label="Link"
              extra="Clicking the banner goes here. Add Button Text to also show a button."
              dependencies={["button_text"]}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_, value) => {
                    if (getFieldValue("button_text") && !value) {
                      return Promise.reject(new Error("Required when button text is set"));
                    }
                    return Promise.resolve();
                  },
                }),
              ]}
            >
              <Input placeholder="/shop" className="rounded-lg h-9.5" />
            </Form.Item>
          </div>
          <div className="grid grid-cols-2 gap-x-4">
            <Form.Item name="button_position" label="Button Position (Desktop)">
              <ButtonPositionPicker />
            </Form.Item>
            <Form.Item name="button_position_mobile" label="Button Position (Mobile)">
              <ButtonPositionPicker emptyText="Same as desktop" />
            </Form.Item>
          </div>
          <Form.Item name="button_new_tab" label="Open link in a new tab" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item
            name="ends_at"
            label="Countdown ends at (optional)"
            extra="Shows a countdown on this banner until then. It disappears by itself when the time passes."
            getValueProps={(v: string | null | undefined) => ({ value: v ? dayjs(v) : null })}
            normalize={(v: dayjs.Dayjs | null) => (v ? v.toISOString() : null)}
          >
            <DatePicker
              showTime={{ format: "h:mm A" }}
              format="DD MMM YYYY, h:mm A"
              disabledDate={(d) => d.isBefore(dayjs(), "day")}
              placeholder="No countdown"
              className="w-full rounded-lg h-9.5"
            />
          </Form.Item>
          <Form.Item name="is_active" label="Active" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Switch />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  );
}
