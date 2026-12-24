using UnrealBuildTool;
public class OctaneNativeTarget : TargetRules {
    public OctaneNativeTarget(TargetInfo Target) : base(Target) {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("OctaneNative");
    }
}
