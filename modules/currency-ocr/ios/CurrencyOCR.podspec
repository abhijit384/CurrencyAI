Pod::Spec.new do |s|
  s.name = 'CurrencyOCR'
  s.version = '1.0.0'
  s.summary = 'Local on-device OCR for CurrencyAI'
  s.description = s.summary
  s.author = 'CurrencyAI'
  s.homepage = 'https://expo.dev'
  s.license = { :type => 'MIT' }
  s.platforms = { :ios => '16.4' }
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision', 'PDFKit', 'UIKit'
  s.source_files = '**/*.{h,m,mm,swift}'
end
