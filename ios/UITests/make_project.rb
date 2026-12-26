# Writes UITests.xcodeproj, which drives the built app in a simulator. Only needed after adding a file or a target.
# usage: gem install xcodeproj && ruby ios/UITests/make_project.rb
require 'xcodeproj'
Dir.chdir(__dir__)
project = Xcodeproj::Project.new('UITests.xcodeproj')
host = project.new_target(:application, 'Host', :ios, '16.0', nil, :swift)
tests = project.new_target(:ui_test_bundle, 'UITests', :ios, '16.0', nil, :swift)
host.add_file_references([project.new_file('Host.swift')])
tests.add_file_references([project.new_file('Tests.swift')])
tests.add_dependency(host)
[host, tests].each do |t|
  t.build_configurations.each do |c|
    c.build_settings.merge!('PRODUCT_BUNDLE_IDENTIFIER' => "app.bookwormguide.tests.#{t.name}", 'GENERATE_INFOPLIST_FILE' => 'YES', 'SWIFT_VERSION' => '5.0', 'TARGETED_DEVICE_FAMILY' => '1', 'PRODUCT_NAME' => '$(TARGET_NAME)', 'CODE_SIGNING_ALLOWED' => 'NO')
  end
end
tests.build_configurations.each { |c| c.build_settings['TEST_TARGET_NAME'] = 'Host' }
project.root_object.attributes['TargetAttributes'] = { tests.uuid => { 'TestTargetID' => host.uuid } }
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(host)
scheme.add_test_target(tests)
scheme.save_as(project.path, 'UITests', true)
