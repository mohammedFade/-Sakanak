export const DEMO_ACCOUNTS = [
  { email: "owner1@sakanak.test", password: "Demo1234!", id: "demo-owner-1", name: "مالك تجريبي 1", role: "owner" },
  { email: "owner2@sakanak.test", password: "Demo1234!", id: "demo-owner-2", name: "مالك تجريبي 2", role: "owner" },
  { email: "tenant@sakanak.test", password: "Demo1234!", id: "demo-tenant", name: "مستأجر تجريبي", role: "tenant" },
  { email: "admin@sakanak.test", password: "Demo1234!", id: "demo-admin", name: "مسؤول تجريبي", role: "admin" }
];

export const DEMO_PROPERTIES = Array.from({ length: 30 }, (_, index) => {
  const n = index + 1;
  const cities = ["الخرطوم", "أم درمان", "بحري"];
  const districts = {
    "الخرطوم": ["المنشية", "الرياض", "العمارات"],
    "أم درمان": ["العباسية", "المرحة", "الهاشماب"],
    "بحري": ["الخدمات", "شمال البحر", "كوبر"]
  };
  const types = ["شقة مفروشة", "غرفة مفروشة", "استوديو", "فيلا مفروشة", "منزل مفروش"];
  const names = [
    "شقة النخبة المفروشة",
    "استوديو الروف الهادئ",
    "فيلا الميريديان الفاخرة",
    "شقة الحديقة المريحة",
    "استوديو الكورنيش",
    "فيلا الواحة الخاصة",
    "شقة الأعمال الحديثة",
    "شقة المناظر الهادئة",
    "استوديو النخيل الذهبي",
    "فيلا الربوة الفاخرة"
  ];
  const city = cities[index % cities.length];
  const district = districts[city][index % 3];
  const photoSets = [
    ["photo-1600585154340-be6161a56a0c","photo-1600210492486-724fe5c67fb0","photo-1600566753086-00f18fb6b3ea"],
    ["photo-1600607687920-4e2a09cf159d","photo-1600573472550-8090b5e0745e","photo-1600566753190-17f0baa2a6c3"],
    ["photo-1600607688969-a5bfcd646154","photo-1600585152915-d208bec867a1","photo-1600607688066-890987f5a2eb"],
    ["photo-1600566753051-f0b89df2dd90","photo-1600573472591-ee6b68d14c68","photo-1600607687644-c7171b42498f"]
  ];
  const photoSet = photoSets[index % photoSets.length];
  const images = photoSet.map((photo, imageIndex) =>
    `https://images.unsplash.com/${photo}?auto=format&fit=crop&w=640&q=72`
  );
  return {
    id: `demo-property-${n}`,
    owner_id: n % 2 === 0 ? "demo-owner-1" : "demo-owner-2",
    title: `${names[index % names.length]} ${n}`,
    description: "شقة عصرية مفروشة بالكامل بتشطيبات راقية، غرفة معيشة واسعة، مطبخ مجهز، وموقع قريب من الأسواق والخدمات الأساسية.",
    property_type: types[index % types.length],
    city,
    district: { city, name: district },
    bedrooms: (index % 4) + 1,
    bathrooms: (index % 3) + 1,
    capacity: (index % 6) + 2,
    amenities: { الكهرباء: true, المياه: true, الإنترنت: index % 2 === 0, التكييف: index % 3 !== 0, المطبخ: true, المواقف: index % 4 === 0 },
    daily_price: 15000 + (index % 8) * 2500,
    weekly_price: 90000 + (index % 8) * 12000,
    monthly_price: 320000 + (index % 8) * 35000,
    phone: "+249900000001",
    whatsapp: "+249900000001",
    status: "approved",
    images: images.map((storage_path, imageIndex) => ({ storage_path, sort_order: imageIndex, is_primary: imageIndex === 0 }))
  };
});
