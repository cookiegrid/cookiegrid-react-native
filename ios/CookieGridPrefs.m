#import <React/RCTBridgeModule.h>

// Stores the choice and the IAB TCF keys in the standard UserDefaults, where ad SDKs read the IABTCF_ keys.
@interface CookieGridPrefs : NSObject <RCTBridgeModule>
@end

@implementation CookieGridPrefs

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup { return NO; }

RCT_EXPORT_METHOD(setValues:(NSDictionary *)values resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
{
  NSUserDefaults *d = [NSUserDefaults standardUserDefaults];
  for (NSString *key in values) {
    id v = values[key];
    // IAB says numbers are stored as integers and everything else as strings.
    if ([v isKindOfClass:[NSNumber class]]) [d setInteger:[v integerValue] forKey:key];
    else [d setObject:[v description] forKey:key];
  }
  resolve(nil);
}

RCT_EXPORT_METHOD(getString:(NSString *)key resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
{
  id v = [[NSUserDefaults standardUserDefaults] objectForKey:key];
  resolve(v == nil ? [NSNull null] : [v description]);
}

RCT_EXPORT_METHOD(remove:(NSArray<NSString *> *)keys resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
{
  NSUserDefaults *d = [NSUserDefaults standardUserDefaults];
  for (NSString *key in keys) [d removeObjectForKey:key];
  resolve(nil);
}

RCT_EXPORT_METHOD(keys:(NSString *)prefix resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
{
  NSMutableArray *out = [NSMutableArray array];
  for (NSString *key in [[NSUserDefaults standardUserDefaults] dictionaryRepresentation]) if ([key hasPrefix:prefix]) [out addObject:key];
  resolve(out);
}

@end
