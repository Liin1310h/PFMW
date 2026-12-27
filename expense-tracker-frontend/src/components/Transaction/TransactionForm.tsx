import { useState, useEffect, useMemo, useRef } from "react";
import { CalendarDays, ChevronDown, MessageSquare } from "lucide-react";
import { RepaymentModal } from "../Loan/RepaymentModal";

import { useSettings } from "../../context/SettingsContext";
import { useLoanCalculator } from "../../hook/useLoanCalculator";
import { createCategory } from "../../services/categoriesService";
import AddCategoryModal from "../../components/Category/AddCategoryModal";
import type { Category } from "../../types/category";
import type { Account } from "../../types/account";
import AddAccountModal from "../../components/Account/AddAccountModal";
import LoanSection from "../../components/Transaction/LoanSection";
import AccountSelectField from "./AccountSelectField";
import AmountCard from "./AmountCard";
import CategorySelectField from "./CategorySelectField";
import TransactionImagePicker from "./TransactionImagePicker";
import TransactionTypeTabs from "./TransactionTypeTabs";
import { validateTransactionImageFiles } from "./transactionImageValidation";
import { useLoanFormState } from "./useLoanFormState";
import VietnameseDateTimeInput from "./VietnameseDateTimeInput";
import type {
  TransactionFormProps,
  TransactionFormSubmitData,
} from "./transactionFormTypes";
import ForecastTreatmentSelect from "../Forecast/ForecastTreatmentSelect";
import { formatNumberForInput, parseInputToNumber } from "../../utils/currencyFormatter";
import { pickDefaultAccount, rememberAccount } from "../../utils/defaultAccount";
import toast from "react-hot-toast";
import { getExchangeRate } from "../../services/currencyService";
import { useTranslation } from "../../hook/useTranslation";
import { uploadImages } from "../../services/mediaService";

import {
  TransactionType,
  ForecastTreatment,
  type TransactionType as TransactionTypeValue,
  type ForecastTreatment as ForecastTreatmentValue,
} from "../../types/enum";

const CATEGORY_TYPE_EXPENSE = 1;
const CATEGORY_TYPE_INCOME = 2;

export default function TransactionForm({
  categories,
  accounts,
  onMetaChange,
  onSubmit,
  loading,
  initialData,
  isEdit,
}: TransactionFormProps) {
  const { t } = useTranslation();
  const { currency } = useSettings();

  // Ghi mới thì chọn sẵn tài khoản dùng lần trước; sửa thì lấy từ initialData.
  const [defaultAccount] = useState(() =>
    isEdit || !Array.isArray(accounts) ? undefined : pickDefaultAccount(accounts),
  );

  const originalTransactionType = initialData?.type ?? TransactionType.Expense;

  //! TRANSACTION DATA
  const [type, setType] = useState<TransactionTypeValue>(
    TransactionType.Expense,
  );
  const [amount, setAmount] = useState("");
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [newPreviews, setNewPreviews] = useState<string[]>([]);
  const newPreviewsRef = useRef<string[]>([]);
  const [note, setNote] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState(
    defaultAccount?.currency ?? currency,
  );
  const [rate, setRate] = useState(1);
  const [rateLoading, setRateLoading] = useState(false);
  const [forecastTreatment, setForecastTreatment] =
    useState<ForecastTreatmentValue>(ForecastTreatment.Normal);

  // ! LOAN
  const loanForm = useLoanFormState();
  const { load: loadLoan, sectionProps: loan } = loanForm;
  const [showSchedule, setShowSchedule] = useState(false);

  // ! CATEGORY STATE
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null,
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [showAddCategory, setShowAddCategory] = useState(false);

  // ! ACCOUNT STATE
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(
    defaultAccount?.id ?? null,
  );
  const [searchAccTerm, setSearchAccTerm] = useState("");
  const [showAddAccount, setShowAddAccount] = useState(false);

  // Sửa giao dịch có sẵn ảnh hoặc cách tính riêng thì mở sẵn để thấy.
  const [showDetails, setShowDetails] = useState(
    () =>
      Boolean(initialData?.imageUrls?.length) ||
      Boolean(initialData?.transactionImages?.length) ||
      (initialData?.forecastTreatment ?? ForecastTreatment.Normal) !==
        ForecastTreatment.Normal,
  );

  const isDebt =
    type === TransactionType.Lend || type === TransactionType.Borrow;

  /*
   * Chỉ hiển thị danh mục phù hợp với loại giao dịch:
   * - Expense: danh mục chi tiêu
   * - Income: danh mục thu nhập
   * - Lend/Borrow: không dùng danh mục
   */
  const filteredCategories = useMemo(() => {
    if (!Array.isArray(categories)) {
      return [];
    }

    const expectedCategoryType =
      type === TransactionType.Expense
        ? CATEGORY_TYPE_EXPENSE
        : type === TransactionType.Income
          ? CATEGORY_TYPE_INCOME
          : null;

    if (expectedCategoryType === null) {
      return [];
    }

    const initialCategoryId =
      initialData?.userCategoryId ?? initialData?.categoryId ?? null;

    return categories.filter((category) => {
      if (category.type !== expectedCategoryType) {
        return false;
      }

      /*
       * Khi tạo mới: chỉ hiển thị category đang hoạt động.
       * Khi sửa: vẫn phải giữ category hiện tại dù đã được lưu trữ,
       * nếu không SearchableSelect sẽ không tìm thấy giá trị đã chọn.
       */
      if (!category.isArchived) {
        return true;
      }

      return Boolean(
        isEdit &&
        initialCategoryId !== null &&
        category.id === initialCategoryId,
      );
    });
  }, [
    categories,
    type,
    isEdit,
    initialData?.categoryId,
    initialData?.userCategoryId,
  ]);

  // todo tìm đối tượng được chọn
  const selectedCategory = useMemo(() => {
    if (selectedCategoryId === null) {
      return undefined;
    }

    return (
      filteredCategories.find(
        (category) => category.id === selectedCategoryId,
      ) ?? categories.find((category) => category.id === selectedCategoryId)
    );
  }, [filteredCategories, categories, selectedCategoryId]);

  const safeAccounts = useMemo(
    () => (Array.isArray(accounts) ? accounts : []),
    [accounts],
  );

  const selectedAccount = useMemo(
    () => safeAccounts.find((account) => account.id === selectedAccountId),
    [safeAccounts, selectedAccountId],
  );

  const getNowLocal = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 16);
  };

  const [transactionFromDate, setTransactionFromDate] = useState(getNowLocal());

  //TODO tính time lệch
  const toLocalInput = (utcString: string) => {
    const date = new Date(utcString);

    const offset = date.getTimezoneOffset();
    const local = new Date(date.getTime() - offset * 60000);

    return local.toISOString().slice(0, 16);
  };

  const schedule = useLoanCalculator(
    parseInputToNumber(amount, selectedCurrency),
    Number(loan.interestRate || 0),
    loan.interestUnit,
    Number(loan.loanDuration || 0),
    loan.durationUnit,
    loan.repaymentMethod,
    {
      startDate: transactionFromDate,
      paymentDayOfMonth:
        loan.paymentDayOfMonth !== ""
          ? Number(loan.paymentDayOfMonth)
          : null,
      isInterestAccruedDaily: loan.isInterestAccruedDaily,
    },
  );

  // TODO Lấy tỷ giá khi Currency hoặc Account thay đổi
  useEffect(() => {
    if (!selectedAccountId) return;
    const selectedAcc = safeAccounts.find(
      (account) => account.id === selectedAccountId,
    );
    if (!selectedAcc) return;

    let cancelled = false;
    const fetchRate = async () => {
      // Nếu cùng loại tiền
      if (selectedCurrency === selectedAcc.currency) {
        if (!cancelled) {
          setRate(1);
          setRateLoading(false);
        }

        return;
      }
      setRateLoading(true);

      try {
        const res = await getExchangeRate(
          selectedCurrency,
          selectedAcc.currency,
        );
        if (!cancelled) {
          setRate(res.result);
        }
      } catch (error) {
        console.error(t.rate.error, error);
        if (!cancelled) {
          setRate(1);
        }
      } finally {
        if (!cancelled) {
          setRateLoading(false);
        }
      }
    };
    void fetchRate();

    return () => {
      cancelled = true;
    };
  }, [selectedCurrency, selectedAccountId, safeAccounts, t.rate.error]);

  // TODO Xử lý khi sửa tran
  useEffect(() => {
    if (!initialData || safeAccounts.length === 0) return;

    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;

      setAmount(
        initialData.amount !== undefined && initialData.amount !== null
          ? formatNumberForInput(
              initialData.amount,
              initialData.currency || "VND",
            )
          : "",
      );

      setSelectedCurrency(initialData.currency || currency);

      const initialTransactionType =
        initialData.type ?? TransactionType.Expense;

      setType(initialTransactionType);

      setForecastTreatment(
        initialTransactionType === TransactionType.Expense
          ? (initialData.forecastTreatment ?? ForecastTreatment.Normal)
          : ForecastTreatment.Normal,
      );

      setSelectedAccountId(
        initialData.fromAccountId || initialData.toAccountId || null,
      );

      setSelectedCategoryId(
        initialData.userCategoryId ?? initialData.categoryId ?? null,
      );

      setTransactionFromDate(
        initialData.transactionFromDate
          ? toLocalInput(initialData.transactionFromDate)
          : initialData.transactionDate
            ? toLocalInput(initialData.transactionDate)
            : getNowLocal(),
      );

      if (initialData.imageUrls) {
        setExistingImages(initialData.imageUrls);
      } else if (initialData.transactionImages) {
        const urls = initialData.transactionImages.map((i) => i.imageUrl);
        setExistingImages(urls);
      }

      if (initialData.loan) {
        loadLoan(initialData.loan);
      }

      setNote(initialData.note ?? "");
    });

    return () => {
      cancelled = true;
    };
  }, [
    initialData,
    initialData?.categoryId,
    initialData?.userCategoryId,
    safeAccounts.length,
    categories.length,
    currency,
    loadLoan,
  ]);

  //TODO Hàm resetForm
  const resetForm = () => {
    setAmount("");
    setNote("");
    setForecastTreatment(ForecastTreatment.Normal);

    loanForm.reset();

    // Giữ nguyên tài khoản để ghi tiếp khoản sau.
    setSelectedCategoryId(null);

    setSearchTerm("");
    setSearchAccTerm("");

    setTransactionFromDate(getNowLocal());

    setExistingImages([]);
    setFiles([]);
    setNewPreviews([]);
  };

  //TODO Validate dữ liệu
  const validateForm = (rawAmount: number) => {
    if (!amount || rawAmount <= 0) {
      toast.error(t.transaction.errorInput);
      return false;
    }
    if (!selectedAccountId) {
      toast.error(t.transaction.errorSelectAccount);
      return false;
    }
    if (
      (type === TransactionType.Expense || type === TransactionType.Income) &&
      !selectedCategoryId
    ) {
      toast.error(t.transaction.errorSelectCategory);
      return false;
    }
    if (isDebt) {
      const loanError = loanForm.validate();

      if (loanError) {
        toast.error(loanError);
        return false;
      }
    }
    const from = new Date(transactionFromDate);
    if (Number.isNaN(from.getTime())) {
      toast.error(t.common.theStartDateIsNotValid);
      return false;
    }

    return true;
  };

  // TODO Handle chọn file và preview
  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;

    const validationError = validateTransactionImageFiles(
      selectedFiles,
      existingImages.length + files.length,
    );

    if (validationError) {
      toast.error(validationError);
      e.target.value = "";
      return;
    }

    const previews = selectedFiles.map((file) => URL.createObjectURL(file));

    setFiles((prev) => [...prev, ...selectedFiles]);
    setNewPreviews((prev) => [...prev, ...previews]);
    e.target.value = "";
  };

  // TODO Xoá ảnh
  const handleRemoveExisting = (index: number) => {
    setExistingImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRemoveNew = (index: number) => {
    const previewUrl = newPreviews[index];

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setFiles((prev) => prev.filter((_, i) => i !== index));
    setNewPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    newPreviewsRef.current = newPreviews;
  }, [newPreviews]);

  useEffect(() => {
    return () => {
      newPreviewsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  /**
   * TODO Hàm thay đổi loại giao dịch
   * @param nextType
   */
  const handleTransactionTypeChange = (nextType: TransactionTypeValue) => {
    /*
     * Type là thuộc tính bất biến khi sửa giao dịch.
     * Backend cũng nên từ chối request đổi type.
     */
    if (isEdit || nextType === type) {
      return;
    }

    const nextIsDebt =
      nextType === TransactionType.Lend || nextType === TransactionType.Borrow;

    /*
     * Mỗi tab sử dụng một tập danh mục khác nhau.
     * Vì vậy khi đổi tab phải xóa hoàn toàn danh mục đã chọn cũ.
     */
    setSelectedCategoryId(null);
    setSearchTerm("");

    setType(nextType);

    if (nextType !== TransactionType.Expense) {
      setForecastTreatment(ForecastTreatment.Normal);
    }

    if (nextIsDebt) {
      return;
    }

    loanForm.setPerson("");
  };

  //TODO Hàm thêm category thành công
  const handleAddCategorySuccess = async (newCategory?: Category) => {
    await onMetaChange?.();

    const expectedCategoryType =
      type === TransactionType.Expense
        ? CATEGORY_TYPE_EXPENSE
        : type === TransactionType.Income
          ? CATEGORY_TYPE_INCOME
          : null;

    if (
      newCategory?.id &&
      expectedCategoryType !== null &&
      newCategory.type === expectedCategoryType
    ) {
      setSelectedCategoryId(newCategory.id);
      setSearchTerm(newCategory.name);
    }

    setShowAddCategory(false);
  };

  // TODO Hàm thêm account thành công
  const handleAddAccountSuccess = async (newAccount?: Account) => {
    await onMetaChange?.();

    if (newAccount?.id) {
      setSelectedAccountId(newAccount.id);
      setSearchAccTerm(newAccount.name);
    }

    setShowAddAccount(false);
  };
  // TODO Hàm lưu
  const handleSave = async () => {
    const rawAmount = parseInputToNumber(amount, selectedCurrency);
    if (!validateForm(rawAmount)) return;

    const imageValidationError = validateTransactionImageFiles(
      files,
      existingImages.length,
    );

    if (imageValidationError) {
      toast.error(imageValidationError);
      return;
    }

    try {
      let uploadedUrls: string[] = [];

      //Upload ảnh mới
      if (files.length > 0) {
        try {
          uploadedUrls = await uploadImages(files, (percent) => {
            console.log("Uploading:", percent + "%");
          });
        } catch (err) {
          console.error(err);
          toast.error(t.transaction.couldNotUploadThePhotos);
          return;
        }
      }
      //Merge ảnh cũ và mới
      const finalImageUrls = [...existingImages, ...uploadedUrls];

      // Gọi API lưu giao dịch
      const payload: TransactionFormSubmitData = {
        accountId: selectedAccountId!,
        amount: rawAmount,
        currency: selectedCurrency,
        type: isEdit ? originalTransactionType : type,
        note: note.trim(),

        transactionFromDate: new Date(transactionFromDate).toISOString(),
        transactionToDate: null,
        userCategoryId: !isDebt ? (selectedCategoryId ?? undefined) : undefined,

        forecastTreatment:
          type === TransactionType.Expense
            ? forecastTreatment
            : ForecastTreatment.Normal,

        // Thêm imageUrls - lọc bỏ các blob URLs tạm thời, giữ lại URL thật
        imageUrls: finalImageUrls,

        loan: isDebt
          ? loanForm.toPayload()
          : undefined,
      };

      await onSubmit(payload);

      newPreviews.forEach((url) => URL.revokeObjectURL(url));
      setFiles([]);
      setNewPreviews([]);
      if (!isEdit) {
        rememberAccount(payload.accountId);
        resetForm();
        setExistingImages([]);
      }
    } catch (error) {
      console.log(t.transaction.errorSave, error);
    }
  };
  return (
    <>
      <div className="mb-4">
        <TransactionTypeTabs
          type={type}
          isEdit={isEdit}
          onChange={handleTransactionTypeChange}
        />

        <AmountCard
          amount={amount}
          setAmount={setAmount}
          selectedCurrency={selectedCurrency}
          setSelectedCurrency={setSelectedCurrency}
          accountCurrency={selectedAccount?.currency}
          rate={rate}
          rateLoading={rateLoading}
        />

        <div className="space-y-4">
          {/* Account + Category / Person */}
          <div
            className={`grid grid-cols-1 gap-4 ${isDebt ? "" : "md:grid-cols-2"}`}
          >
            <AccountSelectField
              accounts={safeAccounts}
              value={selectedAccount}
              onChange={(account) => {
                setSelectedAccountId(account.id);
                // Đã nhập tiền thì giữ cả số lẫn đơn vị; form tự quy đổi sang
                // tiền tệ của tài khoản. Đổi đơn vị ở đây sẽ làm sai số tiền.
                if (!amount) setSelectedCurrency(account.currency);
              }}
              searchValue={searchAccTerm}
              setSearchValue={setSearchAccTerm}
              onAdd={() => setShowAddAccount(true)}
            />

            {!isDebt && (
              // key: đổi loại giao dịch thì đóng dropdown đang mở.
              <CategorySelectField
                key={type}
                categories={filteredCategories}
                value={selectedCategory}
                onChange={(category) => setSelectedCategoryId(category.id)}
                searchValue={searchTerm}
                setSearchValue={setSearchTerm}
                onAdd={() => setShowAddCategory(true)}
              />
            )}
          </div>

          {/* From Date */}
          <div className="space-y-2">
            <label
              htmlFor="transaction-date"
              className="text-sm font-medium text-muted flex items-center gap-2 ml-2"
            >
              <CalendarDays size={12} />
              {t.common.date}
            </label>

            <VietnameseDateTimeInput
              id="transaction-date"
              value={transactionFromDate}
              onChange={setTransactionFromDate}
            />
          </div>

          {isDebt && (
            <LoanSection
              {...loan}
              schedule={schedule}
              currency={selectedCurrency}
              onOpenSchedule={() => setShowSchedule(true)}
            />
          )}

          {/* Note */}
          <div className="space-y-2">
            <label
              htmlFor="transaction-note"
              className="text-sm font-medium text-muted flex items-center gap-2 ml-2"
            >
              <MessageSquare size={12} className="text-primary" />
              {t.common.note}
            </label>

            <textarea
              id="transaction-note"
              rows={1}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.common.detail}
              className="block w-full bg-surface text-ink border border-line p-4 rounded-lg text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted resize-none transition-all"
            />
          </div>

          <div className="!mt-0">
            <button
              type="button"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((current) => !current)}
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 text-left text-sm hover:bg-subtle"
            >
              <span className="min-w-0 truncate">
                <span className="font-medium text-primary">
                  {t.transaction.moreDetails}
                </span>
                {!showDetails && (
                  <span className="ml-2 text-muted">
                    {type === TransactionType.Expense
                      ? t.transaction.moreDetailsHint
                      : t.transaction.moreDetailsLoan}
                  </span>
                )}
              </span>
              <ChevronDown
                size={16}
                className={`shrink-0 text-muted transition-transform ${
                  showDetails ? "rotate-180" : ""
                }`}
              />
            </button>

            {showDetails && (
              <div className="mt-3 space-y-5">
                <TransactionImagePicker
                  existingImages={existingImages}
                  newPreviews={newPreviews}
                  onSelect={handleSelectFiles}
                  onRemoveExisting={handleRemoveExisting}
                  onRemoveNew={handleRemoveNew}
                />

                {type === TransactionType.Expense && (
                  <ForecastTreatmentSelect
                    value={forecastTreatment}
                    onChange={setForecastTreatment}
                    disabled={loading}
                  />
                )}
              </div>
            )}
          </div>

          {/* Nút lưu ghim ở đáy để luôn bấm được trên điện thoại */}
          <div
            className={`sticky bottom-0 z-10 py-2 ${isEdit ? "bg-surface" : "bg-paper"}`}
          >
          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="btn-primary min-h-12 w-full text-base"
          >
            <span className="flex items-center justify-center gap-2">
              {loading ? (
                <>{t.common.loading}</>
              ) : (
                <>
                  {isEdit ? t.transaction.update : t.transaction.save}
                </>
              )}
            </span>
          </button>
          </div>
        </div>
      </div>

      <RepaymentModal
        isOpen={showSchedule}
        onClose={() => setShowSchedule(false)}
        schedules={schedule}
        currency={selectedCurrency}
      />

      <AddCategoryModal
        isOpen={showAddCategory}
        onClose={() => setShowAddCategory(false)}
        onSuccess={handleAddCategorySuccess}
        initialData={null}
        onSubmit={async (payload) => {
          await createCategory(payload);
        }}
        onAddChildren={async () => {
          throw new Error(t.transaction.youCannotCreateASubcategoryFrom);
        }}
      />

      <AddAccountModal
        isOpen={showAddAccount}
        onClose={() => setShowAddAccount(false)}
        onSuccess={handleAddAccountSuccess}
      />
    </>
  );
}
