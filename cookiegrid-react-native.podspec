require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "cookiegrid-react-native"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = "https://cookiegrid.com/developers/"
  s.license      = { :type => "MIT" }
  s.author       = "CookieGrid"
  s.platforms    = { :ios => "14.0" }
  s.source       = { :path => "." }
  s.source_files = "ios/**/*.{h,m}"
  s.dependency "React-Core"
end
