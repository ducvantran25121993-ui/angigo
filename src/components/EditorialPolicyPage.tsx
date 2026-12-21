import React from 'react';
import {
  FileCheck2,
  Sparkles,
  UserCheck,
  ClipboardCheck,
  Utensils,
  Image as ImageIcon,
  Handshake,
  Mail,
  ArrowRight,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { TabType } from '../utils/navigation';

interface EditorialPolicyPageProps {
  onNavigate: (tab: TabType) => void;
}

export const EditorialPolicyPage: React.FC<EditorialPolicyPageProps> = ({ onNavigate }) => {
  const handleContactClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.ctrlKey || e.metaKey || e.button === 1) return;
    e.preventDefault();
    onNavigate('contact');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <article className="max-w-5xl xl:max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 text-stone-800">
      {/* Header Banner */}
      <header className="text-center max-w-4xl mx-auto mb-10 sm:mb-14">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-100/90 text-orange-800 text-xs font-bold uppercase tracking-wider mb-4 border border-orange-200/80">
          <FileCheck2 className="w-3.5 h-3.5 text-orange-600" />
          <span>Minh Bạch &amp; Chất Lượng • Hôm Nay Ăn Gì</span>
        </div>
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-stone-900 tracking-tight leading-tight mb-4">
          Chính Sách Biên Tập &amp; Nội Dung Hỗ Trợ AI
        </h1>
        <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
          Tại <strong className="text-stone-900 font-bold">Hôm Nay Ăn Gì (angigio.com)</strong>, chúng tôi đặt tính minh bạch và trải nghiệm thực tế của người đọc lên hàng đầu. Trang này giải thích rõ cách chúng tôi sử dụng công cụ Trí tuệ nhân tạo (AI) hỗ trợ biên soạn và quy trình kiểm duyệt của con người trước khi mỗi bài viết, công thức hay review quán ăn được đăng tải.
        </p>
        <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-stone-500">
          <Clock className="w-3.5 h-3.5 text-orange-500" />
          <span>Cập nhật lần cuối: 20/12/2026</span>
        </div>
      </header>

      {/* Main Content Sections */}
      <div className="space-y-6 sm:space-y-8">
        {/* 1. Cam kết cốt lõi */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200/80 shadow-xs">
          <div className="flex items-center gap-3 text-orange-600 font-extrabold text-lg sm:text-xl mb-4">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/10 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h2>1. Cam Kết Minh Bạch Cốt Lõi</h2>
          </div>
          <div className="space-y-3.5 text-stone-600 leading-relaxed text-sm sm:text-base">
            <p>
              Chúng tôi <strong className="text-stone-900">không xuất bản tự động</strong> nội dung do AI tạo ra một cách thiếu kiểm soát. Trí tuệ nhân tạo chỉ đóng vai trò trợ lý hỗ trợ sắp xếp ý tưởng và phác thảo bản nháp; <strong className="text-stone-900">100% bài viết công thức nấu ăn, cẩm nang ẩm thực và danh sách quán ngon đều do con người trực tiếp đọc lại, đối chiếu, chỉnh sửa và phê duyệt</strong> trước khi hiển thị tới độc giả.
            </p>
            <p>
              Mục tiêu của chúng tôi là giúp người đọc Việt Nam trả lời câu hỏi <em>“Hôm nay ăn gì?”</em> nhanh hơn, dễ hiểu hơn, bằng những nội dung rõ ràng, có trách nhiệm và không sao chép tràn lan.
            </p>
          </div>
        </section>

        {/* 2. Vai trò của AI vs Con người */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200/80 shadow-xs">
          <div className="flex items-center gap-3 text-orange-600 font-extrabold text-lg sm:text-xl mb-5">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/10 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2>2. Vai Trò Của AI Và Con Người Trong Biên Tập</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <div className="rounded-2xl bg-stone-50 border border-stone-200/80 p-5">
              <div className="flex items-center gap-2 font-bold text-stone-900 text-sm sm:text-base mb-3">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <span>AI được dùng để hỗ trợ</span>
              </div>
              <ul className="list-disc pl-5 space-y-2 text-stone-600 text-sm leading-relaxed">
                <li>Gợi ý dàn ý, cấu trúc trình bày rõ ràng và dễ quét thông tin trên điện thoại.</li>
                <li>Phác thảo bản nháp đầu tiên cho phần mô tả món ăn, câu hỏi thường gặp (FAQ) và bảng tóm tắt nguyên liệu.</li>
                <li>Hỗ trợ rà soát lỗi chính tả, câu chữ lặp ý và định dạng dữ liệu có cấu trúc cho công cụ tìm kiếm.</li>
                <li>Ước tính sơ bộ thời gian chế biến và khoảng năng lượng (calo) mang tính tham khảo.</li>
              </ul>
            </div>

            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-5">
              <div className="flex items-center gap-2 font-bold text-emerald-950 text-sm sm:text-base mb-3">
                <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Biên tập viên (con người) trực tiếp kiểm duyệt</span>
              </div>
              <ul className="list-disc pl-5 space-y-2 text-emerald-950/85 text-sm leading-relaxed">
                <li>Đánh giá tính hợp lý của công thức: định lượng nguyên liệu, thứ tự các bước nấu, mức lửa và mẹo xử lý thực tế.</li>
                <li>Đối chiếu thông tin quán ăn (tên quán, khu vực, địa chỉ, khung giờ mở cửa và mức giá tham khảo) trước khi đăng.</li>
                <li>Biên tập lại văn phong tự nhiên, phù hợp khẩu vị vùng miền và loại bỏ các nhận định phóng đại hoặc thiếu căn cứ.</li>
                <li>Chọn lọc hình ảnh minh họa rõ nét, đúng món, không watermark; quyết định đăng, gộp, cập nhật hoặc gỡ bài lỗi thời.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* 3. Quy trình kiểm duyệt 4 bước */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200/80 shadow-xs">
          <div className="flex items-center gap-3 text-orange-600 font-extrabold text-lg sm:text-xl mb-5">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/10 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <h2>3. Quy Trình Kiểm Duyệt 4 Bước Trước Khi Xuất Bản</h2>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                step: '01',
                title: 'Chọn chủ đề & Nghiên cứu',
                desc: 'Xác định đúng nhu cầu người đọc (món cơm gia đình, công thức theo vùng miền, quán ngon khu vực) và tổng hợp nguồn thông tin liên quan.',
              },
              {
                step: '02',
                title: 'Phác thảo bản nháp',
                desc: 'Tổ chức bố cục logic với sự hỗ trợ của công cụ AI để nội dung mạch lạc, có bảng tóm tắt, nguyên liệu và lưu ý rõ ràng.',
              },
              {
                step: '03',
                title: 'Kiểm duyệt bởi con người',
                desc: 'Ban biên tập rà soát lại độ chính xác, chỉnh sửa câu chữ, kiểm tra ảnh minh họa, loại bỏ thông tin trùng lặp hoặc gây hiểu nhầm.',
              },
              {
                step: '04',
                title: 'Cập nhật & Bảo trì định kỳ',
                desc: 'Tiếp nhận phản hồi của độc giả, rà soát các bài cũ để bổ sung thông tin mới, gộp bài trùng chủ đề và sửa lỗi kịp thời.',
              },
            ].map((item) => (
              <li
                key={item.step}
                className="rounded-2xl bg-orange-50/50 border border-orange-200/70 p-4 flex flex-col"
              >
                <span className="text-xs font-black text-orange-600 tracking-wider mb-1.5">
                  BƯỚC {item.step}
                </span>
                <h3 className="font-bold text-stone-900 text-sm sm:text-base mb-1.5">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {item.desc}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* 4. Phạm vi tham khảo về dinh dưỡng, giá cả & quán ăn */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200/80 shadow-xs">
          <div className="flex items-center gap-3 text-orange-600 font-extrabold text-lg sm:text-xl mb-4">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/10 flex items-center justify-center shrink-0">
              <Utensils className="w-5 h-5" />
            </div>
            <h2>4. Tính Tham Khảo Về Dinh Dưỡng, Công Thức &amp; Địa Điểm</h2>
          </div>
          <div className="space-y-3.5 text-stone-600 leading-relaxed text-sm sm:text-base">
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong className="text-stone-900">Chỉ số dinh dưỡng &amp; calo:</strong> Được ước tính dựa trên khẩu phần phổ thông nhằm hỗ trợ người đọc tham khảo cân đối bữa ăn, <strong>không thay thế tư vấn y khoa hay chuyên gia dinh dưỡng</strong>. Người có bệnh lý nền, chế độ ăn kiêng đặc biệt hoặc dị ứng thực phẩm vui lòng kiểm tra kỹ thành phần nguyên liệu trước khi chế biến hoặc sử dụng.
              </li>
              <li>
                <strong className="text-stone-900">Thông tin quán ăn &amp; quán cafe:</strong> Địa chỉ, giờ mở cửa, thực đơn và mức giá có thể thay đổi theo thời điểm vận hành thực tế của từng quán. Chúng tôi khuyến khích bạn kiểm tra lại nhanh trên Google Maps hoặc kênh chính thức của quán trước khi ghé thăm.
              </li>
              <li>
                <strong className="text-stone-900">Thời gian nấu &amp; hương vị:</strong> Có thể linh hoạt thay đổi tùy loại bếp, nguyên liệu tươi theo mùa và khẩu vị từng gia đình.
              </li>
            </ul>
          </div>
        </section>

        {/* 5. Hình ảnh, bản quyền & nguồn tham khảo */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200/80 shadow-xs">
          <div className="flex items-center gap-3 text-orange-600 font-extrabold text-lg sm:text-xl mb-4">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/10 flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <h2>5. Tiêu Chuẩn Hình Ảnh &amp; Tôn Trọng Bản Quyền</h2>
          </div>
          <div className="space-y-3.5 text-stone-600 leading-relaxed text-sm sm:text-base">
            <p>
              Hình ảnh trên website bao gồm ảnh minh họa do đội ngũ biên tập tự chuẩn bị/tạo mới và ảnh tham khảo phục vụ mô tả món ăn. Chúng tôi ưu tiên ảnh đúng món, rõ nét, tối ưu dung lượng để tải nhanh trên thiết bị di động và không chứa logo/watermark xâm phạm quyền tác giả của đơn vị khác.
            </p>
            <p>
              Nếu bạn là chủ quán ăn, nhiếp ảnh gia hoặc chủ sở hữu bản quyền phát hiện hình ảnh hoặc thông tin cần ghi nguồn, thay thế hoặc gỡ bỏ, vui lòng liên hệ trực tiếp với chúng tôi để được xác minh và xử lý nhanh chóng.
            </p>
          </div>
        </section>

        {/* 6. Tính độc lập thương mại */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200/80 shadow-xs">
          <div className="flex items-center gap-3 text-orange-600 font-extrabold text-lg sm:text-xl mb-4">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/10 flex items-center justify-center shrink-0">
              <Handshake className="w-5 h-5" />
            </div>
            <h2>6. Tính Độc Lập Biên Tập &amp; Liên Kết Đối Tác</h2>
          </div>
          <div className="space-y-3.5 text-stone-600 leading-relaxed text-sm sm:text-base">
            <p>
              Các nút liên kết đặt món nhanh tới <em>ShopeeFood, GrabFood, BeFood</em> hoặc chỉ đường <em>Google Maps</em> nhằm mang lại sự tiện lợi cho người dùng. Trong trường hợp có nội dung tài trợ, hợp tác quảng bá quán ăn hoặc liên kết tiếp thị liên kết (affiliate), điều đó <strong className="text-stone-900">không làm sai lệch cam kết minh bạch</strong> của chúng tôi về thông tin cơ bản và trải nghiệm người đọc.
            </p>
          </div>
        </section>

        {/* 7. Báo lỗi & Liên hệ */}
        <section className="bg-gradient-to-br from-orange-50 to-amber-50/70 rounded-3xl p-6 sm:p-8 border border-orange-200/80 shadow-xs">
          <div className="flex items-center gap-3 text-orange-700 font-extrabold text-lg sm:text-xl mb-4">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/15 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <h2>7. Báo Lỗi Nội Dung &amp; Liên Hệ Ban Biên Tập</h2>
          </div>
          <div className="space-y-3.5 text-stone-700 leading-relaxed text-sm sm:text-base">
            <p>
              Sự góp ý từ bạn đọc giúp kho nội dung của Hôm Nay Ăn Gì ngày càng chính xác hơn. Nếu phát hiện công thức chưa rõ, địa chỉ/giờ mở cửa quán đã thay đổi, hoặc có bất kỳ góp ý nào về quy trình biên tập, vui lòng gửi thông tin qua:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Email ban biên tập:{' '}
                <a
                  href="mailto:tranduc474@gmail.com"
                  className="text-orange-700 font-bold underline hover:text-orange-800"
                >
                  tranduc474@gmail.com
                </a>
              </li>
              <li>
                Hoặc gửi trực tiếp tại trang{' '}
                <a
                  href="/lien-he"
                  onClick={handleContactClick}
                  className="text-orange-700 font-bold underline hover:text-orange-800 inline-flex items-center gap-1"
                >
                  <span>Liên Hệ</span>
                  <ArrowRight className="w-3.5 h-3.5 inline" />
                </a>
              </li>
            </ul>
            <p className="text-xs sm:text-sm text-stone-600 pt-1">
              Chúng tôi sẽ kiểm tra lại phản hồi và cập nhật bài viết (nếu cần điều chỉnh) sớm nhất có thể.
            </p>
          </div>
        </section>
      </div>
    </article>
  );
};
