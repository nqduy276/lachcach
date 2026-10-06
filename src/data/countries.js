// Quốc gia của khách (cũng là nước phát hành thẻ trong demo). Quyết định tiền tệ hiển thị,
// có phải giao dịch xuyên biên giới không và phương thức nào dùng được.

export const COUNTRIES = {
  VN: { code: 'VN', name: 'Việt Nam', currency: 'VND' },
  US: { code: 'US', name: 'Hoa Kỳ', currency: 'USD' },
  JP: { code: 'JP', name: 'Nhật Bản', currency: 'JPY' },
  DE: { code: 'DE', name: 'Đức', currency: 'EUR' },
};

export const MERCHANT_COUNTRY = 'VN';

export const isCrossBorder = (customerCountry) => customerCountry !== MERCHANT_COUNTRY;
