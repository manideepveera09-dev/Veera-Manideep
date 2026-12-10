import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { AlertCircle, ImagePlus, Lock, Sparkles, X } from 'lucide-react';
import { ITEM_CATEGORIES, ItemCategory, ItemType } from '../types/findit';
import { callVisionAgent, compressImageFile } from '../lib/agentClient';
import { CAMPUS_ZONES, validateReportInput } from '../utils/matchingMath';

export interface ReportSubmissionPayload {
  type: ItemType;
  title: string;
  category: ItemCategory;
  publicDescription: string;
  locationArea: string;
  occurredAt: string;
  imageUrl?: string;
  privateDetails: string;
  serialOrIdentifier?: string;
  verificationQuestions: string[];
  expectedAnswers: string[];
}

interface ReportItemModalProps {
  open: boolean;
  defaultType: ItemType;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: ReportSubmissionPayload) => Promise<void>;
}

export function ReportItemModal({
  open,
  defaultType,
  submitting,
  onClose,
  onSubmit,
}: ReportItemModalProps) {
  const [type, setType] = useState<ItemType>(defaultType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory>('Electronics');
  const [publicDescription, setPublicDescription] = useState('');
  const [locationArea, setLocationArea] = useState(CAMPUS_ZONES[0].name);
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [imageUrl, setImageUrl] = useState<string>('');
  const [privateDetails, setPrivateDetails] = useState('');
  const [serialOrIdentifier, setSerialOrIdentifier] = useState('');
  const [q1, setQ1] = useState('What unique sticker, engraving, or lock-screen image is on this item?');
  const [a1, setA1] = useState('');
  const [q2, setQ2] = useState('What accessory or item is stored inside the case or pocket?');
  const [a2, setA2] = useState('');

  const [visionBusy, setVisionBusy] = useState(false);
  const [visionNote, setVisionNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setType(defaultType);
      setErrors([]);
      setVisionNote(null);
    }
  }, [open, defaultType]);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrors([]);
    try {
      const compressed = await compressImageFile(file);
      setImageUrl(compressed);
      setVisionNote('Photo ready. Run Vision Agent to extract tags and verification prompts.');
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Failed to process selected image.']);
    }
  };

  const handleRunVision = async () => {
    if (!imageUrl) return;
    setVisionBusy(true);
    setErrors([]);
    try {
      const res = await callVisionAgent(imageUrl, type);
      if (!title.trim()) setTitle(res.suggestedTitle);
      setCategory(res.suggestedCategory);
      if (!publicDescription.trim()) setPublicDescription(res.aiSummary);
      if (res.suggestedQuestions[0]) setQ1(res.suggestedQuestions[0]);
      if (res.suggestedQuestions[1]) setQ2(res.suggestedQuestions[1]);
      setVisionNote(
        `Vision Agent detected ${res.aiBrand} (${res.aiColors.join(', ')}) · Tags: ${res.aiTags.slice(0, 5).join(', ')}`
      );
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Vision Agent request failed.']);
    } finally {
      setVisionBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const verificationQuestions = [q1.trim(), q2.trim()].filter(Boolean);
    const expectedAnswers = [a1.trim(), a2.trim()].filter(Boolean);

    const validationErrors = validateReportInput({
      type,
      title,
      category,
      publicDescription,
      locationArea,
      occurredAt,
      privateDetails,
      verificationQuestions,
      expectedAnswers,
    });

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors([]);
    try {
      await onSubmit({
        type,
        title: title.trim(),
        category,
        publicDescription: publicDescription.trim(),
        locationArea: locationArea.trim(),
        occurredAt: new Date(occurredAt).toISOString(),
        imageUrl: imageUrl || undefined,
        privateDetails: privateDetails.trim(),
        serialOrIdentifier: serialOrIdentifier.trim() || undefined,
        verificationQuestions,
        expectedAnswers,
      });
      // Reset fields after successful submission
      setTitle('');
      setPublicDescription('');
      setImageUrl('');
      setPrivateDetails('');
      setSerialOrIdentifier('');
      setA1('');
      setA2('');
      setVisionNote(null);
      onClose();
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Failed to submit item report.']);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h2 id="report-modal-title" className="font-display text-lg font-bold text-slate-900">
              Submit Lost or Found Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Intake &amp; Vision Agents sanitize public fields and isolate private verification criteria.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {errors.length > 0 && (
            <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Please correct the following before submitting:</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Type Toggle */}
          <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setType('lost')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                type === 'lost' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Lost Item
            </button>
            <button
              type="button"
              onClick={() => setType('found')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                type === 'found' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Found Item
            </button>
          </div>

          {/* Photo Upload + Vision Agent */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Item Photo (Optional)</p>
                <p className="text-xs text-slate-500">
                  Upload a photo for Vision Agent object, color, and brand extraction.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0">
                <ImagePlus className="w-4 h-4" />
                <span>{imageUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            {imageUrl && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pt-2 border-t border-slate-200">
                <img
                  src={imageUrl}
                  alt="Uploaded preview"
                  className="w-28 h-20 object-cover rounded-lg border border-slate-200 shrink-0"
                />
                <div className="flex-1 space-y-2">
                  {visionNote && <p className="text-xs text-slate-600">{visionNote}</p>}
                  <button
                    type="button"
                    disabled={visionBusy}
                    onClick={handleRunVision}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {visionBusy ? 'Analyzing with Vision Agent...' : 'Analyze Photo with Vision Agent'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Core Public Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="report-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Item Title
              </label>
              <input
                id="report-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Silver 14-inch Laptop in Charcoal Felt Sleeve"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="report-category" className="block text-xs font-semibold text-slate-700 mb-1">
                Category
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="report-occurred" className="block text-xs font-semibold text-slate-700 mb-1">
                Date &amp; Time {type === 'lost' ? 'Last Seen' : 'Found'}
              </label>
              <input
                id="report-occurred"
                type="datetime-local"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="report-location" className="block text-xs font-semibold text-slate-700 mb-1">
                Location Zone
              </label>
              <input
                id="report-location"
                type="text"
                list="campus-zone-suggestions"
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="e.g., Main Science Library"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
              <datalist id="campus-zone-suggestions">
                {CAMPUS_ZONES.map((z) => (
                  <option key={z.name} value={z.name} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="report-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                Public Description (No phone numbers, emails, or secret answers)
              </label>
              <textarea
                id="report-desc"
                rows={3}
                value={publicDescription}
                onChange={(e) => setPublicDescription(e.target.value)}
                placeholder="Describe exterior appearance, color, general wear, and where it was seen..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
          </div>

          {/* Private Verification Section */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
            <div className="flex items-center gap-2 text-slate-900">
              <Lock className="w-4 h-4 text-blue-700" />
              <h3 className="text-sm font-semibold">
                Private Ownership Verification (Never Shown Publicly)
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="report-serial" className="block text-xs font-medium text-slate-700 mb-1">
                  Last 4 Serial / Unique ID (Optional)
                </label>
                <input
                  id="report-serial"
                  type="text"
                  value={serialOrIdentifier}
                  onChange={(e) => setSerialOrIdentifier(e.target.value)}
                  placeholder="e.g., 4821"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="report-private-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Private Distinguishing Notes
                </label>
                <input
                  id="report-private-notes"
                  type="text"
                  value={privateDetails}
                  onChange={(e) => setPrivateDetails(e.target.value)}
                  placeholder="Hidden markings, wallpaper, contents..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label htmlFor="report-q1" className="block text-xs font-medium text-slate-700">
                Verification Question 1 (Shown to claimant)
              </label>
              <input
                id="report-q1"
                type="text"
                value={q1}
                onChange={(e) => setQ1(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
              <label htmlFor="report-a1" className="block text-xs font-medium text-slate-700">
                Expected Secret Answer 1 (Isolated)
              </label>
              <input
                id="report-a1"
                type="text"
                value={a1}
                onChange={(e) => setA1(e.target.value)}
                placeholder="e.g., Alpine mountain wallpaper"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label htmlFor="report-q2" className="block text-xs font-medium text-slate-700">
                Verification Question 2 (Optional)
              </label>
              <input
                id="report-q2"
                type="text"
                value={q2}
                onChange={(e) => setQ2(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
              <label htmlFor="report-a2" className="block text-xs font-medium text-slate-700">
                Expected Secret Answer 2 (Optional)
              </label>
              <input
                id="report-a2"
                type="text"
                value={a2}
                onChange={(e) => setA2(e.target.value)}
                placeholder="e.g., Silver USB-C SD adapter"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? 'Running Intake & Matching Agents...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
